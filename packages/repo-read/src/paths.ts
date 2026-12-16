/** Files repo-read writes. The scanner skips these so output never feeds back into itself. */
export const GENERATED_PATHS = [
  "CLAUDE.md",
  "AGENTS.md",
  "init.md",
  "docs/architecture.md",
  ".sdlcopilot/enrichment.json",
] as const;

export const ENRICHMENT_PATH = ".sdlcopilot/enrichment.json";
