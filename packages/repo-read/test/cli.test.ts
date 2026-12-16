import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { run } from "../src/cli.js";

const fixture = fileURLToPath(new URL("./fixtures/node-app", import.meta.url));

let dir: string;
let out: string[];
let err: string[];
const io = () => ({ cwd: dir, log: (m: string) => out.push(m), error: (m: string) => err.push(m) });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "repo-read-"));
  await cp(fixture, dir, { recursive: true });
  out = [];
  err = [];
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("repo-read cli", () => {
  it("prints help and version", async () => {
    expect(await run(["--version"], io())).toBe(0);
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(out[0]).toBe(version);
    expect(await run([], io())).toBe(0);
    expect(out[1]).toContain("Usage:");
  });

  it("rejects unknown commands", async () => {
    expect(await run(["nope"], io())).toBe(2);
    expect(err[0]).toContain("Unknown command");
  });

  it("init --dry-run writes nothing", async () => {
    expect(await run(["init", "--dry-run"], io())).toBe(0);
    expect(out.join("\n")).toContain("[dry-run] created   CLAUDE.md");
    await expect(readFile(join(dir, "CLAUDE.md"), "utf8")).rejects.toThrow();
  });

  it("init creates files with project facts, then is idempotent", async () => {
    await run(["init"], io());
    const claude = await readFile(join(dir, "CLAUDE.md"), "utf8");
    expect(claude).toContain("demo-app");
    expect(claude).toContain("npm run lint   # eslint .");
    await readFile(join(dir, "AGENTS.md"), "utf8");
    expect(await readFile(join(dir, "init.md"), "utf8")).toContain("Getting started");

    out = [];
    await run(["init"], io());
    expect(out.every((l) => l.includes("unchanged"))).toBe(true);
  });

  it("init writes docs/architecture.md with a mermaid diagram and links it from CLAUDE.md", async () => {
    await run(["init"], io());
    const arch = await readFile(join(dir, "docs/architecture.md"), "utf8");
    expect(arch).toContain("```mermaid\nflowchart LR");
    expect(arch).toContain("| `src` | 2 |");
    expect(await readFile(join(dir, "CLAUDE.md"), "utf8")).toContain("docs/architecture.md");
  });

  it("check fails when files are missing, passes after init, and fails again when the project changes", async () => {
    expect(await run(["check"], io())).toBe(1);
    expect(err.join("\n")).toContain("missing: CLAUDE.md");

    await run(["init"], io());
    out = [];
    err = [];
    expect(await run(["check"], io())).toBe(0);
    expect(out[0]).toContain("up to date");

    await writeFile(join(dir, "src/extra.ts"), "export const x = 1;\n");
    expect(await run(["check"], io())).toBe(1);
    expect(err.join("\n")).toContain("out of date: docs/architecture.md");
  });

  it("diagram prints mermaid", async () => {
    expect(await run(["diagram"], io())).toBe(0);
    expect(out[0]).toMatch(/^flowchart LR\n/);
  });

  it("diagram fails cleanly when there is no JS/TS code", async () => {
    await run(["init"], io());
    await rm(join(dir, "src"), { recursive: true });
    await rm(join(dir, "test"), { recursive: true });
    err = [];
    expect(await run(["diagram"], io())).toBe(1);
    expect(err[0]).toContain("No JavaScript or TypeScript modules");
  });

  it("preserves hand-written content on update", async () => {
    await writeFile(join(dir, "CLAUDE.md"), "# Mine\n\nDo not delete me.\n");
    await run(["init"], io());
    const claude = await readFile(join(dir, "CLAUDE.md"), "utf8");
    expect(claude).toContain("Do not delete me.");
    expect(claude).toContain("sdlcopilot:start overview");
  });
});
