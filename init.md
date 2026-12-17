# sdlcopilot-monorepo: Onboarding

<!-- sdlcopilot:start overview -->
## Overview

**sdlcopilot-monorepo**

SDLCopilot is an open-source, AI-native SDLC toolkit published as npm packages, each covering one stage of the lifecycle. The repo-read package scans a project's files and generates CLAUDE.md, AGENTS.md, init.md and docs/architecture.md, optionally using an LLM to write a summary, module purposes and conventions with evidence. It is used by engineers and AI coding agents who need up-to-date project documentation.

_Written by an LLM (claude-sonnet-5-5[1m]) from `README.md`, `packages/repo-read/src/cli.ts`. Review before relying on it._

- Languages: TypeScript (24 files), JavaScript (4 files)
- Stack: TypeScript, Vitest
- Package manager: npm
- CI: GitHub Actions
- Workspaces: packages/*
<!-- sdlcopilot:end overview -->

<!-- sdlcopilot:start commands -->
## Commands

```sh
npm run build   # tsc -b packages/core packages/repo-read
npm run typecheck   # tsc -b packages/core packages/repo-read
npm run test   # vitest run
npm run clean   # rm -rf packages/*/dist packages/*/*.tsbuildinfo
```
<!-- sdlcopilot:end commands -->

<!-- sdlcopilot:start structure -->
## Structure

- Top-level directories: `packages/`, `scripts/`
<!-- sdlcopilot:end structure -->

<!-- sdlcopilot:start architecture -->
## Architecture

See [docs/architecture.md](docs/architecture.md) for the module diagram. Largest modules: `packages/repo-read`, `packages/core`, `scripts`, `(root)`.
<!-- sdlcopilot:end architecture -->

<!-- sdlcopilot:start testing -->
## Testing

- Run tests: `npm test`
- Test files were found in the repository.
<!-- sdlcopilot:end testing -->

<!-- sdlcopilot:start getting-started -->
## Getting started

```sh
npm install
npm run build
npm test
```
<!-- sdlcopilot:end getting-started -->

<!-- sdlcopilot:start conventions -->
## Conventions

- Generated documentation content must sit between ` sdlcopilot:start id ` and ` sdlcopilot:end id ` markers so re-running the tool only rewrites those blocks and keeps hand-written text. (`packages/core/src/managed.ts`, `README.md`)
- Every LLM-produced statement (summary, module purpose, convention) must include an `evidence` array of repo-relative paths copied exactly from the sent file headers; statements without valid evidence are dropped. (`packages/repo-read/src/enrich.ts`)
- Module ids referenced by the LLM must match ids from the detected module graph exactly. (`packages/repo-read/src/enrich.ts`)
- Test files live under `packages/*/test/**/*.test.ts` and are run with Vitest. (`vitest.config.ts`)
- Build and typecheck use TypeScript project references across `packages/core` and `packages/repo-read`. (`vitest.config.ts`)
- All packages are versioned in lockstep; internal dependency ranges are updated to match whenever a version is set. (`scripts/set-version.mjs`)
- A release is only valid if the git tag is `vX.Y.Z`, every package's version matches it, and internal dependency ranges match it too. (`scripts/check-release.mjs`)
- LLM enrichment is opt-in (`--llm`), redacts secrets before sending, and caches its result in `.sdlcopilot/enrichment.json`; without `--llm`, cached results are reused and no model is called. (`README.md`, `packages/repo-read/src/cli.ts`)

_Written by an LLM (claude-sonnet-5-5[1m]). Review before relying on it._
<!-- sdlcopilot:end conventions -->
