import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { extractImports, isGraphSource } from "../src/graph.js";
import { scanProject } from "../src/scan.js";
import { renderMermaid } from "../src/diagram.js";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "repo-read-graph-"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function write(files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(dir, path)), { recursive: true });
    await writeFile(join(dir, path), content);
  }
}

describe("extractImports", () => {
  it("finds static, type, side-effect, re-export, require and dynamic imports", () => {
    const src = `
      import a from "./a.js";
      import type { B } from './b';
      import "./side";
      import {
        c,
        d,
      } from "./multi";
      export * from "./re";
      export { e } from "./re2";
      const f = require("./cjs");
      const g = await import("./lazy");
      export const notAnImport = "./nope";
    `;
    expect(extractImports(src).sort()).toEqual(
      ["./a.js", "./b", "./side", "./multi", "./re", "./re2", "./cjs", "./lazy"].sort(),
    );
  });
});

describe("isGraphSource", () => {
  it("keeps source files and skips tests, d.ts and fixtures", () => {
    expect(isGraphSource("src/a.ts")).toBe(true);
    expect(isGraphSource("src/a.test.ts")).toBe(false);
    expect(isGraphSource("src/a.d.ts")).toBe(false);
    expect(isGraphSource("test/fixtures/x.js")).toBe(false);
    expect(isGraphSource("README.md")).toBe(false);
  });
});

describe("module graph", () => {
  it("builds modules and edges under src/", async () => {
    await write({
      "package.json": JSON.stringify({ name: "app" }),
      "src/index.ts": `import { routes } from "./api/routes.js";\nimport "./db";`,
      "src/api/routes.ts": `import { user } from "../services/user.js";\nimport { other } from "../services/other.js";`,
      "src/services/user.ts": `import { db } from "../db/client.js";`,
      "src/services/other.ts": `export const other = 1;`,
      "src/db/index.ts": `export const x = 1;`,
      "src/db/client.ts": `export const db = 1;`,
      "src/api/routes.test.ts": `import "../db/client.js";`,
    });
    const { graph } = await scanProject(dir);
    expect(graph.modules).toEqual([
      { id: "src", files: 1 },
      { id: "src/api", files: 1 },
      { id: "src/db", files: 2 },
      { id: "src/services", files: 2 },
    ]);
    expect(graph.edges).toEqual([
      { from: "src", to: "src/api", count: 1 },
      { from: "src", to: "src/db", count: 1 },
      { from: "src/api", to: "src/services", count: 2 },
      { from: "src/services", to: "src/db", count: 1 },
    ]);
  });

  it("links workspace packages through their package names", async () => {
    await write({
      "package.json": JSON.stringify({ name: "mono", workspaces: ["packages/*"] }),
      "packages/core/package.json": JSON.stringify({ name: "@x/core" }),
      "packages/core/src/index.ts": `export const a = 1;`,
      "packages/cli/package.json": JSON.stringify({ name: "@x/cli" }),
      "packages/cli/src/main.ts": `import { a } from "@x/core";\nimport "@x/core/sub";\nimport "left-pad";`,
    });
    const { graph } = await scanProject(dir);
    expect(graph.modules.map((m) => m.id)).toEqual(["packages/cli", "packages/core"]);
    expect(graph.edges).toEqual([{ from: "packages/cli", to: "packages/core", count: 2 }]);
  });

  it("returns an empty graph for a project without JS/TS", async () => {
    await write({ "main.py": "print('hi')" });
    expect((await scanProject(dir)).graph).toEqual({ modules: [], edges: [] });
  });
});

describe("renderMermaid", () => {
  const graph = {
    modules: [
      { id: "src/api", files: 3 },
      { id: "src/db", files: 1 },
      { id: "tiny", files: 1 },
    ],
    edges: [
      { from: "src/api", to: "src/db", count: 4 },
      { from: "src/api", to: "tiny", count: 1 },
    ],
  };

  it("renders nodes, edges and counts", () => {
    const { mermaid, omitted } = renderMermaid(graph);
    expect(omitted).toBe(0);
    expect(mermaid.startsWith("flowchart LR")).toBe(true);
    expect(mermaid).toContain('n0["src/api<br/>3 files"]');
    expect(mermaid).toContain('n1["src/db<br/>1 file"]');
    expect(mermaid).toContain("n0 -->|4| n1");
    expect(mermaid).toContain("n0 --> n2");
  });

  it("keeps the largest modules and reports omitted ones", () => {
    const { mermaid, omitted } = renderMermaid(graph, { maxNodes: 2 });
    expect(omitted).toBe(1);
    expect(mermaid).not.toContain("tiny");
    expect(mermaid).not.toContain("n2");
  });
});
