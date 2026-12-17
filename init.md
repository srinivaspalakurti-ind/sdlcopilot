# sdlcopilot-monorepo: Onboarding

<!-- sdlcopilot:start overview -->
## Overview

**sdlcopilot-monorepo**

SDLCopilot is an npm monorepo toolkit that scans a JavaScript/TypeScript project and generates documentation files (CLAUDE.md, AGENTS.md, init.md, docs/architecture.md) describing its structure. It can optionally call an LLM to write summaries, module purposes and conventions, citing evidence files. It is used by developers and AI coding agents who need up-to-date project context.

_Written by an LLM (claude-sonnet-5-5[1m]) from `README.md`, `packages/repo-read/src/cli.ts`, `packages/repo-read/src/generate.ts`. Review before relying on it._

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

- Build and typecheck use TypeScript project references (tsc -b) across packages/core and packages/repo-read. (`tsconfig.json`, `package.json`, `tsconfig.base.json`)
- Tests are written with Vitest and must live under packages/*/test/**/*.test.ts; the @sdlcopilot/core import is aliased to its source file in vitest.config.ts. (`vitest.config.ts`, `package.json`)
- All packages must share the same version, and a release is blocked unless the git tag, package.json versions and internal dependency ranges all match (scripts/check-release.mjs). (`scripts/check-release.mjs`, `scripts/set-version.mjs`, `.github/workflows/release.yml`)
- On release, @sdlcopilot/core must be published before @sdlcopilot/repo-read because repo-read depends on core. (`.github/workflows/release.yml`)
- CI must pass typecheck, test and build, then run the CLI's own check command so the repo's generated docs stay up to date with the code (dogfooding). (`.github/workflows/ci.yml`)
- Generated doc content must stay inside matching <!‑‑ sdlcopilot:start id ‑‑> / <!‑‑ sdlcopilot:end id ‑‑> marker pairs; hand-written text outside those markers is preserved on regeneration. (`packages/core/src/managed.ts`, `README.md`)

_Written by an LLM (claude-sonnet-5-5[1m]). Review before relying on it._
<!-- sdlcopilot:end conventions -->
