import type { ModuleGraph } from "@sdlcopilot/core";

export interface MermaidResult {
  mermaid: string;
  /** Modules left out to keep the diagram readable. */
  omitted: number;
}

const label = (text: string) => text.replace(/["<>]/g, "'");

/** Render the module graph as a Mermaid flowchart, keeping the largest `maxNodes` modules. */
export function renderMermaid(graph: ModuleGraph, opts: { maxNodes?: number } = {}): MermaidResult {
  const maxNodes = opts.maxNodes ?? 25;
  const kept = [...graph.modules]
    .sort((a, b) => b.files - a.files || a.id.localeCompare(b.id))
    .slice(0, maxNodes)
    .sort((a, b) => a.id.localeCompare(b.id));
  const ids = new Map(kept.map((m, i) => [m.id, `n${i}`]));

  const lines = ["flowchart LR"];
  for (const m of kept) {
    lines.push(`  ${ids.get(m.id)}["${label(m.id)}<br/>${m.files} ${m.files === 1 ? "file" : "files"}"]`);
  }
  for (const e of graph.edges) {
    const from = ids.get(e.from);
    const to = ids.get(e.to);
    if (from && to) lines.push(e.count > 1 ? `  ${from} -->|${e.count}| ${to}` : `  ${from} --> ${to}`);
  }
  return { mermaid: lines.join("\n"), omitted: graph.modules.length - kept.length };
}
