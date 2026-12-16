# sdlcopilot-monorepo: Onboarding

<!-- sdlcopilot:start overview -->
## Overview

**sdlcopilot-monorepo**

- Languages: TypeScript (18 files), JavaScript (5 files)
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
