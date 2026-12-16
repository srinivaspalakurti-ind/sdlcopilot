import type { ProjectModel } from "@sdlcopilot/core";

export interface GeneratedFile {
  path: string;
  title: string;
  sections: Record<string, string>;
}

const runScript = (m: ProjectModel, name: string) =>
  m.packageManager === "npm" || !m.packageManager ? `npm run ${name}` : `${m.packageManager} run ${name}`;

function overview(m: ProjectModel): string {
  const langs = Object.entries(m.languages)
    .sort((a, b) => b[1] - a[1])
    .map(([l, n]) => `${l} (${n} files)`)
    .join(", ");
  const lines = [`## Overview`, ""];
  lines.push(m.description ? `**${m.name}**: ${m.description}` : `**${m.name}**`);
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
  if (m.entrypoints.length) lines.push(`- Entrypoints: ${m.entrypoints.map((e) => `\`${e}\``).join(", ")}`);
  if (m.topLevelDirs.length) lines.push(`- Top-level directories: ${m.topLevelDirs.map((d) => `\`${d}/\``).join(", ")}`);
  return lines.join("\n");
}

function testing(m: ProjectModel): string {
  if (!m.hasTests && !m.testCommand) return "## Testing\n\nNo tests detected.";
  const lines = ["## Testing", ""];
  if (m.testCommand) lines.push(`- Run tests: \`${m.testCommand}\``);
  if (m.hasTests) lines.push("- Test files were found in the repository.");
  return lines.join("\n");
}

function sharedSections(m: ProjectModel): Record<string, string> {
  return { overview: overview(m), commands: commands(m), structure: structure(m), testing: testing(m) };
}

export function generateFiles(m: ProjectModel): GeneratedFile[] {
  const shared = sharedSections(m);
  return [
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
}
