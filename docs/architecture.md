# sdlcopilot-monorepo: Architecture

<!-- sdlcopilot:start diagram -->
## Module diagram

```mermaid
flowchart LR
  n0["(root)<br/>1 file"]
  n1["packages/core<br/>4 files"]
  n2["packages/repo-read<br/>13 files"]
  n3["scripts<br/>2 files"]
  n2 -->|9| n1
```

Arrows point from the importing module to the imported one. A number is the count of import statements.
<!-- sdlcopilot:end diagram -->

<!-- sdlcopilot:start modules -->
## Modules

| Module | Files | Imports from | Purpose |
|---|---|---|---|
| `(root)` | 1 | - | Monorepo configuration, workspace setup, CI/release workflows and version-management scripts. (`package.json`, `tsconfig.json`, `.github/workflows/ci.yml`) |
| `packages/core` | 4 | - | Defines shared project model and LLM provider types plus the managed-section writer used to update generated docs without clobbering hand-written text. (`packages/core/src/types.ts`, `packages/core/src/llm.ts`, `packages/core/src/managed.ts`) |
| `packages/repo-read` | 13 | `packages/core` | CLI that scans a repository, builds a module import graph, optionally enriches it via an LLM, and generates CLAUDE.md, AGENTS.md, init.md and docs/architecture.md. (`packages/repo-read/src/cli.ts`, `packages/repo-read/src/scan.ts`, `packages/repo-read/src/generate.ts`) |
| `scripts` | 2 | - | Release helper scripts: lockstep version setting across packages and tag/version consistency checks before publishing. (`scripts/set-version.mjs`, `scripts/check-release.mjs`) |

_Purposes written by an LLM (claude-sonnet-5-5[1m]). Review before relying on them._
<!-- sdlcopilot:end modules -->
