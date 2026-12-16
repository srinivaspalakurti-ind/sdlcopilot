import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { applyManagedSections } from "@sdlcopilot/core";
import { generateFiles } from "./generate.js";
import { scanProject } from "./scan.js";

export interface InitResult {
  path: string;
  status: "created" | "updated" | "unchanged";
}

/** Scan the project and write or update generated files. With dryRun, nothing is written. */
export async function init(root: string, opts: { dryRun?: boolean } = {}): Promise<InitResult[]> {
  const model = await scanProject(root);
  const results: InitResult[] = [];
  for (const file of generateFiles(model)) {
    const target = join(root, file.path);
    let existing: string | undefined;
    try {
      existing = await readFile(target, "utf8");
    } catch {
      existing = undefined;
    }
    const next = applyManagedSections(existing, file.title, file.sections);
    const status = existing === undefined ? "created" : existing === next ? "unchanged" : "updated";
    if (status !== "unchanged" && !opts.dryRun) {
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, next, "utf8");
    }
    results.push({ path: file.path, status });
  }
  return results;
}
