import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { init } from "./init.js";
import { scanProject } from "./scan.js";
import { renderMermaid } from "./diagram.js";
import { createProvider, DEFAULT_MODEL } from "./providers.js";
import type { LlmProvider } from "@sdlcopilot/core";

const VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const HELP = `repo-read ${VERSION}

Usage:
  repo-read init [--dry-run] [--llm]  Generate or update CLAUDE.md, AGENTS.md, init.md, docs/architecture.md
  repo-read check                     Exit 1 if those files are missing or out of date (for CI)
  repo-read diagram                   Print the module diagram as Mermaid
  repo-read scan                      Print the detected project model as JSON

Options:
  --cwd <dir>        Project directory (default: current directory)
  --dry-run          Show what would change without writing. With --llm, lists the files that would be sent
  --llm              Ask a model to write summaries, module purposes and conventions.
                     Sends selected source files (secrets redacted) to the provider. Off by default.
  --provider <name>  Model provider (default: anthropic). Needs ANTHROPIC_API_KEY, or
                     ANTHROPIC_AUTH_TOKEN for a gateway (with ANTHROPIC_BASE_URL)
  --model <id>       Model id (default: ${DEFAULT_MODEL}; or REPO_READ_MODEL, or ANTHROPIC_MODEL)
  --force            With --llm, call the model even if the input has not changed
  -h, --help         Show help
  -v, --version      Show version

The model's output is saved to .sdlcopilot/enrichment.json. Without --llm, init and check reuse that
file and never call a model.
`;

export interface Io {
  log: (msg: string) => void;
  error: (msg: string) => void;
  cwd: string;
  env?: Record<string, string | undefined>;
  /** Overrides the provider created from flags and env. Used by tests. */
  provider?: LlmProvider;
}

/** A stand-in for dry runs: names the target but refuses to call anything, and needs no API key. */
function previewProvider(name = "anthropic", model = DEFAULT_MODEL): LlmProvider {
  return {
    name,
    model,
    complete: async () => {
      throw new Error("A dry run never calls a model.");
    },
  };
}

export async function run(argv: string[], io: Io): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
        "dry-run": { type: "boolean" },
        llm: { type: "boolean" },
        force: { type: "boolean" },
        provider: { type: "string" },
        model: { type: "string" },
        cwd: { type: "string" },
      },
    });
  } catch (e) {
    io.error(`${(e as Error).message}\n\n${HELP}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.version) {
    io.log(VERSION);
    return 0;
  }
  const [command] = positionals;
  if (values.help || !command) {
    io.log(HELP);
    return 0;
  }
  const root = resolve(io.cwd, values.cwd ?? ".");

  if (command === "scan") {
    io.log(JSON.stringify(await scanProject(root), null, 2));
    return 0;
  }
  if (command === "diagram") {
    const model = await scanProject(root);
    if (model.graph.modules.length === 0) {
      io.error("No JavaScript or TypeScript modules found.");
      return 1;
    }
    io.log(renderMermaid(model.graph).mermaid);
    return 0;
  }
  if (command === "init") {
    const dryRun = values["dry-run"] ?? false;
    let provider: LlmProvider | undefined;
    if (values.llm) {
      try {
        provider =
          io.provider ??
          (dryRun
            ? previewProvider(values.provider, values.model ?? io.env?.["REPO_READ_MODEL"] ?? io.env?.["ANTHROPIC_MODEL"])
            : createProvider({ provider: values.provider, model: values.model, env: io.env ?? {} }));
      } catch (e) {
        io.error((e as Error).message);
        return 2;
      }
    }
    let report;
    try {
      report = await init(root, { dryRun, llm: provider ? { provider, force: values.force } : undefined });
    } catch (e) {
      io.error(`LLM enrichment failed: ${(e as Error).message}\nNo files were changed.`);
      return 1;
    }
    for (const r of report.files) io.log(`${dryRun ? "[dry-run] " : ""}${r.status.padEnd(9)} ${r.path}`);
    const en = report.enrichment;
    if (en.context && provider) {
      const sent = en.context.files.map((f) => `  ${f.path} (${f.chars} chars)`).join("\n");
      const verb = dryRun ? "Would send" : "Sent";
      io.log(`${verb} ${en.context.files.length} files (${en.context.totalChars} chars) to ${provider.name}/${provider.model}:\n${sent}`);
      if (en.context.skipped) io.log(`${en.context.skipped} more files were left out (size budget or sensitive names).`);
    }
    if (en.status === "refreshed") {
      io.log(`enrichment refreshed (${en.model}), saved to .sdlcopilot/enrichment.json`);
      if (en.dropped) io.log(`${en.dropped} statements were dropped because they cited no valid file.`);
    } else if (en.status === "unchanged") io.log("enrichment unchanged: input is the same, model not called (use --force to override)");
    else if (en.status === "saved") io.log(`enrichment: using saved ${en.model} output`);
    return 0;
  }
  if (command === "check") {
    const { files: results } = await init(root, { dryRun: true });
    const stale = results.filter((r) => r.status !== "unchanged");
    if (stale.length === 0) {
      io.log("repo-read files are up to date.");
      return 0;
    }
    for (const r of stale) io.error(`${r.status === "created" ? "missing" : "out of date"}: ${r.path}`);
    io.error("Run `repo-read init` to update them.");
    return 1;
  }
  io.error(`Unknown command: ${command}\n\n${HELP}`);
  return 2;
}
