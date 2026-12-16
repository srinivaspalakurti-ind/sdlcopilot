import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { applyManagedSections } from "@sdlcopilot/core";
import type { LlmProvider } from "@sdlcopilot/core";
import { buildContext } from "./context.js";
import type { Context } from "./context.js";
import { enrich, loadEnrichment, pruneEnrichment, saveEnrichment } from "./enrich.js";
import { generateFiles } from "./generate.js";
import { scanDetailed } from "./scan.js";

export interface InitResult {
  path: string;
  status: "created" | "updated" | "unchanged";
}

export interface InitOptions {
  /** Preview only: nothing is written and no model is called. */
  dryRun?: boolean;
  /** Ask a model to write summaries. Without this, only a previously saved enrichment is used. */
  llm?: { provider: LlmProvider; force?: boolean };
}

export interface EnrichmentReport {
  /**
   * none: no enrichment in use. saved: using the saved one. refreshed: model called and saved.
   * unchanged: model not called because the input is the same. preview: dry run, model not called.
   */
  status: "none" | "saved" | "refreshed" | "unchanged" | "preview";
  model?: string;
  /** Statements the model made that were dropped for lacking valid evidence. */
  dropped?: number;
  /** What would be sent to the model. Set when `llm` was requested. */
  context?: Pick<Context, "files" | "totalChars" | "skipped">;
}

export interface InitReport {
  files: InitResult[];
  enrichment: EnrichmentReport;
}

/** Scan the project and write or update generated files. */
export async function init(root: string, opts: InitOptions = {}): Promise<InitReport> {
  const scan = await scanDetailed(root);
  const saved = await loadEnrichment(root);
  let enrichment = saved;
  let report: EnrichmentReport = saved ? { status: "saved", model: saved.model } : { status: "none" };

  if (opts.llm) {
    const ctx = await buildContext(root, scan);
    const context = { files: ctx.files, totalChars: ctx.totalChars, skipped: ctx.skipped };
    if (opts.dryRun) {
      report = { ...report, status: "preview", context };
    } else {
      const result = await enrich(
        ctx,
        scan.model.graph.modules.map((m) => m.id),
        opts.llm.provider,
        { cached: saved, force: opts.llm.force },
      );
      enrichment = result.enrichment;
      if (result.status === "refreshed") await saveEnrichment(root, result.enrichment);
      report = {
        status: result.status === "refreshed" ? "refreshed" : "unchanged",
        model: result.enrichment.model,
        dropped: result.dropped,
        context,
      };
    }
  }

  const live = enrichment ? pruneEnrichment(enrichment, new Set(scan.files)) : undefined;
  const files: InitResult[] = [];
  for (const file of generateFiles(scan.model, live)) {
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
    files.push({ path: file.path, status });
  }
  return { files, enrichment: report };
}
