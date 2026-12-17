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
| `(root)` | 1 | - | Configures the monorepo build, typecheck, test and clean scripts and the Vitest test runner. (`vitest.config.ts`) |
| `packages/core` | 4 | - | Defines shared types (ProjectModel, ModuleGraph, LlmProvider, Enrichment) and the managed-section writer used to update generated docs without losing hand-written text. (`packages/core/src/index.ts`, `packages/core/src/types.ts`, `packages/core/src/llm.ts`, `packages/core/src/managed.ts`) |
| `packages/repo-read` | 13 | `packages/core` | Implements the CLI and logic to scan a repo, build a module import graph, optionally call an LLM for enrichment, and generate CLAUDE.md, AGENTS.md, init.md and docs/architecture.md. (`packages/repo-read/src/cli.ts`, `packages/repo-read/src/scan.ts`, `packages/repo-read/src/generate.ts`, `packages/repo-read/src/enrich.ts`, `packages/repo-read/src/index.ts`) |
| `scripts` | 2 | - | Holds release helper scripts that set lockstep versions across packages and validate a release tag against package.json versions. (`scripts/set-version.mjs`, `scripts/check-release.mjs`) |

_Purposes written by an LLM (claude-sonnet-5-5[1m]). Review before relying on them._
<!-- sdlcopilot:end modules -->
