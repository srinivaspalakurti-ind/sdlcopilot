import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
    expect(out[0]).toBe("0.0.1");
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

  it("preserves hand-written content on update", async () => {
    await writeFile(join(dir, "CLAUDE.md"), "# Mine\n\nDo not delete me.\n");
    await run(["init"], io());
    const claude = await readFile(join(dir, "CLAUDE.md"), "utf8");
    expect(claude).toContain("Do not delete me.");
    expect(claude).toContain("sdlcopilot:start overview");
  });
});
