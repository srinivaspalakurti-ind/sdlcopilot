import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { init } from "./init.js";
import { scanProject } from "./scan.js";
import { renderMermaid } from "./diagram.js";

const VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const HELP = `repo-read ${VERSION}

Usage:
  repo-read init [--dry-run]   Generate or update CLAUDE.md, AGENTS.md, init.md, docs/architecture.md
  repo-read check              Exit 1 if those files are missing or out of date (for CI)
  repo-read diagram            Print the module diagram as Mermaid
  repo-read scan               Print the detected project model as JSON

Options:
  --cwd <dir>    Project directory (default: current directory)
  --dry-run      Show what would change without writing
  -h, --help     Show help
  -v, --version  Show version
`;

export interface Io {
  log: (msg: string) => void;
  error: (msg: string) => void;
  cwd: string;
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
    const results = await init(root, { dryRun });
    for (const r of results) io.log(`${dryRun ? "[dry-run] " : ""}${r.status.padEnd(9)} ${r.path}`);
    return 0;
  }
  if (command === "check") {
    const results = await init(root, { dryRun: true });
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
