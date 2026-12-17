# Changelog

All packages are versioned together.

## Unreleased

### @sdlcopilot/repo-read
- `--llm` works behind gateways: `ANTHROPIC_AUTH_TOKEN` is sent as a bearer token, and
  `ANTHROPIC_MODEL` selects the model.
- The model now sees build and CI config, and up to 5 files per module with at most 2 entry files,
  so large logic files are no longer crowded out by thin `index` and `cli` files.
- The prompt asks for contributor conventions that are visible in the cited files, and no longer
  lets the model report the tool's own prompt rules as conventions. It must not present how the
  code happens to be structured as a rule unless a cited file requires or enforces it.
- Model text can no longer open or close a managed-section marker. Comment delimiters are defused
  with non-breaking hyphens instead of being deleted, so the text still reads correctly.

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
