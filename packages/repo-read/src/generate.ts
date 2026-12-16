import type { Enrichment, ProjectModel } from "@sdlcopilot/core";
import { renderMermaid } from "./diagram.js";

export interface GeneratedFile {
  path: string;
  title: string;
  sections: Record<string, string>;
}

const runScript = (m: ProjectModel, name: string) =>
  m.packageManager === "npm" || !m.packageManager ? `npm run ${name}` : `${m.packageManager} run ${name}`;

const code = (paths: string[]) => paths.map((p) => `\`${p}\``).join(", ");

function overview(m: ProjectModel, e?: Enrichment): string {
  const langs = Object.entries(m.languages)
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `${l} (${n} files)`)
    .join(", ");
  const lines = [`## Overview`, ""];
  lines.push(m.description ? `**${m.name}**: ${m.description}` : `**${m.name}**`);
  if (e?.summary) {
    lines.push(
      "",
      e.summary.text,
      "",
      `_Written by an LLM (${e.model}) from ${code(e.summary.evidence)}. Review before relying on it._`,
    );
  }
  if (langs) lines.push("", `- Languages: ${langs}`);
  if (m.frameworks.length) lines.push(`- Stack: ${m.frameworks.join(", ")}`);
  if (m.packageManager) lines.push(`- Package manager: ${m.packageManager}`);
  if (m.ci.length) lines.push(`- CI: ${m.ci.join(", ")}`);
  if (m.workspaces.length) lines.push(`- Workspaces: ${m.workspaces.join(", ")}`);
  return lines.join("\n");
}

function commands(m: ProjectModel): string {
  const names = Object.keys(m.scripts);
  if (names.length === 0) return "## Commands\n\nNo scripts detected.";
  const rows = names.map((n) => `${runScript(m, n)}   # ${m.scripts[n]}`);
  return ["## Commands", "", "```sh", ...rows, "```"].join("\n");
}

function structure(m: ProjectModel): string {
  const lines = ["## Structure", ""];
  if (m.entrypoints.length) lines.push(`- Entrypoints: ${code(m.entrypoints)}`);
  if (m.topLevelDirs.length) lines.push(`- Top-level directories: ${m.topLevelDirs.map((d) => `\`${d}/\``).join(", ")}`);
  return lines.join("\n");
}

function conventions(e: Enrichment): string {
  const items = e.conventions.map((c) => `- ${c.text} (${code(c.evidence)})`);
  return ["## Conventions", "", ...items, "", `_Written by an LLM (${e.model}). Review before relying on it._`].join("\n");
}

function testing(m: ProjectModel): string {
  if (!m.hasTests && !m.testCommand) return "## Testing\n\nNo tests detected.";
  const lines = ["## Testing", ""];
  if (m.testCommand) lines.push(`- Run tests: \`${m.testCommand}\``);
  if (m.hasTests) lines.push("- Test files were found in the repository.");
  return lines.join("\n");
}

function architectureLink(m: ProjectModel): string {
  const top = [...m.graph.modules].sort((a, b) => b.files - a.files).slice(0, 5).map((x) => x.id);
  return [
    "## Architecture",
    "",
    `See [docs/architecture.md](docs/architecture.md) for the module diagram. Largest modules: ${code(top)}.`,
  ].join("\n");
}

function sharedSections(m: ProjectModel, e?: Enrichment): Record<string, string> {
  const sections: Record<string, string> = {
    overview: overview(m, e),
    commands: commands(m),
    structure: structure(m),
  };
  if (m.graph.modules.length > 0) sections["architecture"] = architectureLink(m);
  if (e?.conventions.length) sections["conventions"] = conventions(e);
  sections["testing"] = testing(m);
  return sections;
}

function architectureFile(m: ProjectModel, e?: Enrichment): GeneratedFile {
  const { mermaid, omitted } = renderMermaid(m.graph);
  const diagram = ["## Module diagram", "", "```mermaid", mermaid, "```"];
  diagram.push(
    "",
    "Arrows point from the importing module to the imported one. A number is the count of import statements.",
  );
  if (omitted > 0) diagram.push("", `${omitted} smaller modules are not shown.`);

  const deps = new Map<string, string[]>();
  for (const edge of m.graph.edges) deps.set(edge.from, [...(deps.get(edge.from) ?? []), edge.to]);
  const purposes = new Map((e?.modules ?? []).map((n) => [n.id, n]));
  const withPurpose = purposes.size > 0;
  const rows = m.graph.modules.map((mod) => {
    const to = code(deps.get(mod.id) ?? []) || "-";
    const row = `| \`${mod.id}\` | ${mod.files} | ${to} |`;
    if (!withPurpose) return row;
    const note = purposes.get(mod.id);
    return `${row} ${note ? `${note.purpose.replace(/\|/g, "\\|")} (${code(note.evidence)})` : "-"} |`;
  });
  const table = [
    "## Modules",
    "",
    `| Module | Files | Imports from |${withPurpose ? " Purpose |" : ""}`,
    `|---|---|---|${withPurpose ? "---|" : ""}`,
    ...rows,
  ];
  if (withPurpose && e) table.push("", `_Purposes written by an LLM (${e.model}). Review before relying on them._`);

  return {
    path: "docs/architecture.md",
    title: `${m.name}: Architecture`,
    sections: { diagram: diagram.join("\n"), modules: table.join("\n") },
  };
}

export function generateFiles(m: ProjectModel, enrichment?: Enrichment): GeneratedFile[] {
  const shared = sharedSections(m, enrichment);
  const files: GeneratedFile[] = [
    { path: "CLAUDE.md", title: `${m.name}: Claude Code guide`, sections: shared },
    { path: "AGENTS.md", title: `${m.name}: Agent guide`, sections: shared },
    {
      path: "init.md",
      title: `${m.name}: Onboarding`,
      sections: {
        ...shared,
        "getting-started": [
          "## Getting started",
          "",
          "```sh",
          `${m.packageManager ?? "npm"} install`,
          ...(m.scripts["build"] ? [runScript(m, "build")] : []),
          ...(m.testCommand ? [m.testCommand] : []),
          "```",
        ].join("\n"),
      },
    },
  ];
  if (m.graph.modules.length > 0) files.push(architectureFile(m, enrichment));
  return files;
}
