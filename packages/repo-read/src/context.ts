import { readFile, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import { isGraphSource, moduleOf } from "./graph.js";
import { isSensitivePath, redact } from "./redact.js";
import type { ScanResult } from "./scan.js";

export interface ContextFile {
  path: string;
  chars: number;
}

export interface Context {
  /** Everything that will be sent to the model. */
  prompt: string;
  files: ContextFile[];
  totalChars: number;
  /** Number of candidate files left out because of the size budget. */
  skipped: number;
}

export interface ContextOptions {
  maxChars?: number;
  perFileChars?: number;
  filesPerModule?: number;
}

const MAX_SOURCE_BYTES = 200_000;
const MAX_ENTRY_FILES = 2;
const MAX_WORKFLOWS = 2;
const CONFIG_FILES = [
  "package.json",
  "tsconfig.json",
  "tsconfig.base.json",
  "eslint.config.js",
  "eslint.config.mjs",
  "eslint.config.ts",
  ".eslintrc",
  ".eslintrc.json",
  ".prettierrc",
  ".prettierrc.json",
  "CONTRIBUTING.md",
  "Makefile",
  "Dockerfile",
];
const ENTRY_NAMES = /^(index|main|app|server|cli|bin)\.[cm]?[jt]sx?$/;

async function pickModuleFiles(
  root: string,
  files: string[],
  limit: number,
): Promise<string[]> {
  const sized: Array<{ path: string; size: number; entry: boolean }> = [];
  for (const path of files) {
    try {
      const size = (await stat(join(root, path))).size;
      if (size <= MAX_SOURCE_BYTES) sized.push({ path, size, entry: ENTRY_NAMES.test(posix.basename(path)) });
    } catch {
      /* unreadable file */
    }
  }
  const bySize = (a: { size: number; path: string }, b: { size: number; path: string }) =>
    b.size - a.size || a.path.localeCompare(b.path);
  // Entry files show how a module is used, but they are often thin. Cap them so the
  // largest files, where the logic usually lives, still get slots.
  const entries = sized.filter((f) => f.entry).sort(bySize).slice(0, MAX_ENTRY_FILES);
  const picked = new Set(entries.map((f) => f.path));
  const rest = sized.filter((f) => !picked.has(f.path)).sort(bySize);
  return [...entries, ...rest].slice(0, limit).map((f) => f.path);
}

/** Choose which files the model sees: README, build and CI config, entrypoints, then the key files of each module. */
export async function buildContext(root: string, scan: ScanResult, opts: ContextOptions = {}): Promise<Context> {
  const maxChars = opts.maxChars ?? 60_000;
  const perFile = opts.perFileChars ?? 3_000;
  const perModule = opts.filesPerModule ?? 5;
  const { model, files } = scan;
  const fileSet = new Set(files);
  const wsDirs = [...scan.workspaceDirs.keys()].sort((a, b) => b.length - a.length);

  const candidates: string[] = [];
  for (const readme of ["README.md", "readme.md", "README"]) if (fileSet.has(readme)) candidates.push(readme);
  // Build, lint and CI config is where most real contributor rules live, and it is small.
  for (const name of CONFIG_FILES) if (fileSet.has(name)) candidates.push(name);
  candidates.push(...files.filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f)).slice(0, MAX_WORKFLOWS));
  for (const e of model.entrypoints) {
    const path = posix.normalize(e.replace(/^\.\//, ""));
    if (fileSet.has(path)) candidates.push(path);
  }
  const byModule = new Map<string, string[]>();
  for (const f of files.filter(isGraphSource)) {
    const m = moduleOf(f, wsDirs);
    byModule.set(m, [...(byModule.get(m) ?? []), f]);
  }
  for (const mod of [...model.graph.modules].sort((a, b) => b.files - a.files || a.id.localeCompare(b.id))) {
    candidates.push(...(await pickModuleFiles(root, byModule.get(mod.id) ?? [], perModule)));
  }

  const facts = {
    name: model.name,
    description: model.description,
    languages: model.languages,
    frameworks: model.frameworks,
    scripts: model.scripts,
    entrypoints: model.entrypoints,
    modules: model.graph.modules.map((m) => ({
      id: m.id,
      files: m.files,
      importsFrom: model.graph.edges.filter((e) => e.from === m.id).map((e) => e.to),
    })),
  };
  const header = redact(`# Detected project facts\n\n${JSON.stringify(facts, null, 2)}\n\n# Files\n`);

  const chosen: ContextFile[] = [];
  const blocks: string[] = [];
  let total = header.length;
  let skipped = 0;
  const seen = new Set<string>();
  for (const path of candidates) {
    if (seen.has(path)) continue;
    seen.add(path);
    if (isSensitivePath(path)) {
      skipped++;
      continue;
    }
    let text: string;
    try {
      text = await readFile(join(root, path), "utf8");
    } catch {
      continue;
    }
    text = redact(text);
    if (text.length > perFile) text = `${text.slice(0, perFile)}\n[truncated]`;
    const block = `\n=== ${path} ===\n${text}\n`;
    if (total + block.length > maxChars) {
      skipped++;
      continue;
    }
    total += block.length;
    blocks.push(block);
    chosen.push({ path, chars: text.length });
  }

  return { prompt: header + blocks.join(""), files: chosen, totalChars: total, skipped };
}
