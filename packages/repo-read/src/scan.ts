import { execFile } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { promisify } from "node:util";
import { join, extname } from "node:path";
import type { PackageManager, ProjectModel } from "@sdlcopilot/core";
import { GENERATED_PATHS } from "./paths.js";
import { buildGraph, resolveWorkspaces } from "./graph.js";

const ALWAYS_IGNORED = new Set([
  "node_modules", ".git", "dist", "build", "out", "coverage", ".next", ".nuxt",
  ".turbo", ".cache", ".venv", "venv", "__pycache__", "target", ".idea", ".vscode",
  ".DS_Store",
]);

const MAX_FILES = 20_000;

const LANGUAGES: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript",
  ".mjs": "JavaScript", ".cjs": "JavaScript", ".py": "Python", ".go": "Go",
  ".rs": "Rust", ".java": "Java", ".kt": "Kotlin", ".rb": "Ruby", ".php": "PHP",
  ".cs": "C#", ".swift": "Swift", ".c": "C", ".cpp": "C++", ".vue": "Vue", ".svelte": "Svelte",
};

const FRAMEWORKS: Record<string, string> = {
  react: "React", next: "Next.js", vue: "Vue", nuxt: "Nuxt", svelte: "Svelte",
  "@angular/core": "Angular", express: "Express", fastify: "Fastify", koa: "Koa",
  "@nestjs/core": "NestJS", vite: "Vite", vitest: "Vitest", jest: "Jest",
  mocha: "Mocha", playwright: "Playwright", "@playwright/test": "Playwright",
  cypress: "Cypress", typescript: "TypeScript", tailwindcss: "Tailwind CSS",
  prisma: "Prisma", "@prisma/client": "Prisma", eslint: "ESLint", prettier: "Prettier",
};

const LOCKFILES: Array<[string, PackageManager]> = [
  ["pnpm-lock.yaml", "pnpm"], ["yarn.lock", "yarn"], ["bun.lockb", "bun"],
  ["bun.lock", "bun"], ["package-lock.json", "npm"],
];

const ENTRYPOINT_CANDIDATES = [
  "src/index.ts", "src/main.ts", "src/app.ts", "src/server.ts", "src/index.js",
  "src/main.js", "index.js", "index.ts", "server.js", "app.js", "main.py", "app.py", "main.go",
];

interface PackageJson {
  name?: string;
  description?: string;
  main?: string;
  module?: string;
  bin?: string | Record<string, string>;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/** Plain-name entries from .gitignore. Glob and negation patterns are not supported yet. */
async function readGitignoreNames(root: string): Promise<Set<string>> {
  const names = new Set<string>();
  try {
    const text = await readFile(join(root, ".gitignore"), "utf8");
    for (const raw of text.split("\n")) {
      const line = raw.trim().replace(/^\//, "").replace(/\/$/, "");
      if (line && !line.startsWith("#") && !line.startsWith("!") && !/[*?[\]]/.test(line) && !line.includes("/")) {
        names.add(line);
      }
    }
  } catch {
    /* no .gitignore */
  }
  return names;
}

async function walk(root: string, ignored: Set<string>, excludePaths: Set<string>): Promise<string[]> {
  const files: string[] = [];
  const visit = async (dir: string, rel: string): Promise<void> => {
    if (files.length >= MAX_FILES) return;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (ignored.has(entry.name) || entry.isSymbolicLink()) continue;
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (excludePaths.has(relPath)) continue;
      if (entry.isDirectory()) await visit(join(dir, entry.name), relPath);
      else if (entry.isFile()) files.push(relPath);
      if (files.length >= MAX_FILES) return;
    }
  };
  await visit(root, "");
  return files;
}

const execFileAsync = promisify(execFile);

async function git(root: string, args: string[]): Promise<string[]> {
  const { stdout } = await execFileAsync("git", ["-C", root, ...args, "-z"], {
    maxBuffer: 256 * 1024 * 1024,
  });
  return stdout.split("\0").filter(Boolean);
}

/**
 * Files git would consider part of the project: tracked plus untracked, minus everything any
 * .gitignore excludes (nested files, globs and negations included). Returns undefined when the
 * directory is not in a git repository or git is unavailable.
 */
async function gitFiles(root: string): Promise<string[] | undefined> {
  try {
    const listed = await git(root, ["ls-files", "--cached", "--others", "--exclude-standard"]);
    const deleted = new Set(await git(root, ["ls-files", "--deleted"]));
    return [...new Set(listed)].filter((f) => !deleted.has(f));
  } catch {
    return undefined;
  }
}

async function listFiles(root: string, exclude: Set<string>): Promise<string[]> {
  const fromGit = await gitFiles(root);
  if (fromGit) {
    return fromGit
      .filter((f) => !exclude.has(f) && !f.split("/").some((part) => ALWAYS_IGNORED.has(part)))
      .sort()
      .slice(0, MAX_FILES);
  }
  const ignored = new Set([...ALWAYS_IGNORED, ...(await readGitignoreNames(root))]);
  return walk(root, ignored, exclude);
}

export interface ScanResult {
  model: ProjectModel;
  /** Repo-relative paths of all scanned files. */
  files: string[];
  /** Workspace package directory -> package name. */
  workspaceDirs: Map<string, string>;
}

export async function scanProject(root: string): Promise<ProjectModel> {
  return (await scanDetailed(root)).model;
}

export async function scanDetailed(root: string): Promise<ScanResult> {
  // Generated files are excluded so they can never influence their own content.
  const files = await listFiles(root, new Set(GENERATED_PATHS));

  const languages: Record<string, number> = {};
  for (const f of files) {
    const lang = LANGUAGES[extname(f)];
    if (lang) languages[lang] = (languages[lang] ?? 0) + 1;
  }

  let pkg: PackageJson = {};
  try {
    pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8")) as PackageJson;
  } catch {
    /* not a Node project, or unreadable */
  }

  let packageManager: PackageManager | undefined;
  for (const [file, pm] of LOCKFILES) {
    if (await exists(join(root, file))) {
      packageManager = pm;
      break;
    }
  }
  if (!packageManager && pkg.name) packageManager = "npm";

  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const frameworks = [...new Set(Object.keys(deps).flatMap((d) => FRAMEWORKS[d] ?? []))].sort();

  const entrypoints = new Set<string>();
  for (const e of [pkg.main, pkg.module]) if (e) entrypoints.add(e);
  if (typeof pkg.bin === "string") entrypoints.add(pkg.bin);
  else if (pkg.bin) Object.values(pkg.bin).forEach((b) => entrypoints.add(b));
  for (const c of ENTRYPOINT_CANDIDATES) if (files.includes(c)) entrypoints.add(c);

  const workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : (pkg.workspaces?.packages ?? []);

  const scripts = pkg.scripts ?? {};
  const hasTests = files.some((f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || /(^|\/)tests?\//.test(f));
  const testCommand = scripts["test"] ? `${packageManager ?? "npm"} test` : undefined;

  const ci: string[] = [];
  if (files.some((f) => f.startsWith(".github/workflows/"))) ci.push("GitHub Actions");
  if (files.includes(".gitlab-ci.yml")) ci.push("GitLab CI");
  if (files.includes("Jenkinsfile")) ci.push("Jenkins");

  const topLevelDirs = [...new Set(files.filter((f) => f.includes("/")).map((f) => f.split("/")[0]!))]
    .filter((d) => !d.startsWith("."))
    .sort();

  const workspaceDirs = await resolveWorkspaces(root, workspaces);
  const model: ProjectModel = {
    name: pkg.name ?? root.split("/").filter(Boolean).pop() ?? "project",
    description: pkg.description,
    languages,
    packageManager,
    frameworks,
    scripts,
    entrypoints: [...entrypoints].sort(),
    workspaces,
    hasTests,
    testCommand,
    ci,
    topLevelDirs,
    fileCount: files.length,
    graph: await buildGraph(root, files, workspaceDirs),
  };
  return { model, files, workspaceDirs };
}
