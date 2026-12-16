export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

export interface ModuleNode {
  /** Directory path of the module, for example "packages/core" or "src/api". */
  id: string;
  files: number;
}

export interface ModuleEdge {
  from: string;
  to: string;
  /** Number of import statements from `from` into `to`. */
  count: number;
}

/** Module-level import graph (JS/TS only for now). */
export interface ModuleGraph {
  modules: ModuleNode[];
  edges: ModuleEdge[];
}

/** Deterministic facts about a project. Every generator reads from this. */
export interface ProjectModel {
  name: string;
  description?: string;
  /** Number of files per language. */
  languages: Record<string, number>;
  packageManager?: PackageManager;
  frameworks: string[];
  scripts: Record<string, string>;
  entrypoints: string[];
  workspaces: string[];
  hasTests: boolean;
  testCommand?: string;
  ci: string[];
  /** Top-level directories, excluding ignored ones. */
  topLevelDirs: string[];
  fileCount: number;
  graph: ModuleGraph;
}
