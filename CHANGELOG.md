# Changelog

All packages are versioned together.

## 0.1.0

First release.

### @sdlcopilot/repo-read
- `init` generates or updates `CLAUDE.md`, `AGENTS.md`, `init.md` and `docs/architecture.md`.
  Generated text sits between markers, so hand-written text in the same files is kept.
- `check` exits 1 when those files are missing or out of date, for use in CI.
- `diagram` prints a Mermaid module diagram built from JavaScript and TypeScript imports.
  Workspace packages link to each other through their package names.
- `scan` prints the detected project model as JSON.
- `init --llm` (opt-in, Anthropic) adds a summary, module purposes and conventions. Each statement
  cites files that were sent to the model, secrets are redacted, and the result is cached in
  `.sdlcopilot/enrichment.json`. `--dry-run --llm` lists what would be sent without calling anything.

### @sdlcopilot/core
- `ProjectModel` and module graph types, LLM provider and enrichment types.
- `applyManagedSections`, which also removes managed blocks that are no longer generated.

### Known limits
- JavaScript and TypeScript only. Imports are found with regular expressions.
- `.gitignore` support covers plain names, not glob patterns.
- Anthropic is the only LLM provider.
