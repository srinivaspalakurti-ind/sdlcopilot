import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { scanProject } from "../src/scan.js";

const fixture = fileURLToPath(new URL("./fixtures/node-app", import.meta.url));

describe("scanProject", () => {
  it("detects the project facts", async () => {
    const m = await scanProject(fixture);
    expect(m.name).toBe("demo-app");
    expect(m.description).toBe("A demo Express app");
    expect(m.packageManager).toBe("npm");
    expect(m.frameworks).toEqual(["Express", "TypeScript", "Vitest"]);
    expect(m.testCommand).toBe("npm test");
    expect(m.hasTests).toBe(true);
    expect(m.ci).toEqual(["GitHub Actions"]);
    expect(m.entrypoints).toContain("src/index.js");
    expect(m.scripts["lint"]).toBe("eslint .");
  });

  it("counts languages and skips ignored directories", async () => {
    const m = await scanProject(fixture);
    expect(m.languages).toEqual({ JavaScript: 2, TypeScript: 1 });
    expect(m.topLevelDirs).toEqual(["src", "test"]);
  });
});

describe("scanProject file selection", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "repo-read-scan-"));
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  async function write(files: Record<string, string>) {
    for (const [path, content] of Object.entries(files)) {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content);
    }
  }
  const sh = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });

  const layout = {
    "package.json": JSON.stringify({ name: "p" }),
    ".gitignore": "*.generated.js\n/build-output\n",
    "src/a.ts": "export const a = 1;",
    "src/b.generated.js": "x",
    "build-output/c.js": "x",
    "pkg/.gitignore": "local.js\n",
    "pkg/local.js": "x",
    "pkg/kept.js": "x",
  };

  it("follows every .gitignore rule when the project is a git repo", async () => {
    await write(layout);
    sh("init", "-q");
    const m = await scanProject(dir);
    expect(m.languages).toEqual({ TypeScript: 1, JavaScript: 1 });
    expect(m.topLevelDirs).toEqual(["pkg", "src"]);
  });

  it("does not count tracked files that were deleted from disk", async () => {
    await write(layout);
    sh("init", "-q");
    sh("add", "-A");
    await rm(join(dir, "pkg/kept.js"));
    expect((await scanProject(dir)).languages).toEqual({ TypeScript: 1 });
  });

  it("falls back to a directory walk outside git, honouring plain-name ignores", async () => {
    await write({ ...layout, ".gitignore": "build-output\n" });
    const m = await scanProject(dir);
    // Glob and nested ignore rules are only applied inside a git repo.
    expect(m.languages).toEqual({ TypeScript: 1, JavaScript: 3 });
    expect(m.topLevelDirs).toEqual(["pkg", "src"]);
  });
});
