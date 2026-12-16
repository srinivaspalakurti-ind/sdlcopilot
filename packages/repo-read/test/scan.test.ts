import { describe, expect, it } from "vitest";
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
