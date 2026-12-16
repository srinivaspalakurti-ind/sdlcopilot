import { readdir, readFile, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import type { ModuleGraph } from "@sdlcopilot/core";

const SOURCE_EXT = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
const MAX_FILE_BYTES = 1_000_000;

/** Maps a written extension to the source extensions it may refer to (TS emits `.js` imports). */
const EXT_ALIASES: Record<string, string[]> = {
  ".js": [".ts", ".tsx", ".js", ".jsx"],
  ".jsx": [".tsx", ".jsx"],
  ".mjs": [".mts", ".mjs"],
  ".cjs": [".cts", ".cjs"],
};

const IMPORT_PATTERNS = [
  /(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"]([^'"\n]+)['"]/g,
  /\brequire\(\s*['"]([^'"\n]+)['"]\s*\)/g,
  /\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g,
];

export function isGraphSource(file: string): boolean {
  if (file.endsWith(".d.ts")) return false;
  if (!SOURCE_EXT.some((e) => file.endsWith(e))) return false;
  if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(file)) return false;
  return !/(^|\/)(tests?|__tests__|fixtures)\//.test(file);
}

export function extractImports(source: string): string[] {
  const found = new Set<string>();
  for (const pattern of IMPORT_PATTERNS) {
    for (const m of source.matchAll(pattern)) found.add(m[1]!);
  }
  return [...found];
}

/** Workspace package directory -> package name. Supports literal paths and `dir/*` patterns. */
export async function resolveWorkspaces(root: string, patterns: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const tryDir = async (dir: string) => {
    try {
      const pkg = JSON.parse(await readFile(join(root, dir, "package.json"), "utf8")) as { name?: string };
      if (pkg.name) result.set(dir, pkg.name);
    } catch {
      /* not a package */
    }
  };
  for (const raw of patterns) {
    const pattern = raw.replace(/^\.\//, "").replace(/\/$/, "");
    if (pattern.endsWith("/*")) {
      const base = pattern.slice(0, -2);
      try {
        for (const e of await readdir(join(root, base), { withFileTypes: true })) {
          if (e.isDirectory()) await tryDir(`${base}/${e.name}`);
        }
      } catch {
        /* missing directory */
      }
    } else if (!/[*?[\]{}]/.test(pattern)) {
      await tryDir(pattern);
    }
  }
  return result;
}

export function moduleOf(file: string, workspaceDirs: string[]): string {
  for (const dir of workspaceDirs) if (file.startsWith(`${dir}/`)) return dir;
  const parts = file.split("/");
  if (parts[0] === "src") return parts.length > 2 ? `src/${parts[1]}` : "src";
  return parts.length > 1 ? parts[0]! : "(root)";
}

function resolveRelative(fromFile: string, spec: string, fileSet: Set<string>): string | undefined {
  const base = posix.normalize(posix.join(posix.dirname(fromFile), spec));
  const candidates = [base];
  const ext = posix.extname(base);
  if (EXT_ALIASES[ext]) {
    const stem = base.slice(0, -ext.length);
    for (const e of EXT_ALIASES[ext]!) candidates.push(stem + e);
  }
  for (const e of SOURCE_EXT) candidates.push(base + e);
  for (const e of SOURCE_EXT) candidates.push(`${base}/index${e}`);
  return candidates.find((c) => fileSet.has(c));
}

export async function buildGraph(
  root: string,
  files: string[],
  workspaces: Map<string, string>,
): Promise<ModuleGraph> {
  const sources = files.filter(isGraphSource);
  const fileSet = new Set(sources);
  const workspaceDirs = [...workspaces.keys()].sort((a, b) => b.length - a.length);
  const nameToDir = new Map([...workspaces].map(([dir, name]) => [name, dir]));

  const fileCounts = new Map<string, number>();
  for (const f of sources) {
    const m = moduleOf(f, workspaceDirs);
    fileCounts.set(m, (fileCounts.get(m) ?? 0) + 1);
  }

  const edgeCounts = new Map<string, number>();
  for (const file of sources) {
    const from = moduleOf(file, workspaceDirs);
    let text: string;
    try {
      const abs = join(root, file);
      if ((await stat(abs)).size > MAX_FILE_BYTES) continue;
      text = await readFile(abs, "utf8");
    } catch {
      continue;
    }
    for (const spec of extractImports(text)) {
      let to: string | undefined;
      if (spec.startsWith(".")) {
        const target = resolveRelative(file, spec, fileSet);
        if (target) to = moduleOf(target, workspaceDirs);
      } else {
        for (const [name, dir] of nameToDir) {
          if (spec === name || spec.startsWith(`${name}/`)) to = dir;
        }
      }
      if (to && to !== from) {
        const key = `${from}\u0000${to}`;
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
    }
  }

  return {
    modules: [...fileCounts]
      .map(([id, n]) => ({ id, files: n }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    edges: [...edgeCounts]
      .map(([key, count]) => {
        const [from, to] = key.split("\u0000") as [string, string];
        return { from, to, count };
      })
      .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  };
}
