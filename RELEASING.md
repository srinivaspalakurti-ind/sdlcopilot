# Releasing

All packages share one version (lockstep). Releases are published by GitHub Actions
(`.github/workflows/release.yml`) with npm provenance when a `vX.Y.Z` tag is pushed.

## One-time setup
1. Create the `sdlcopilot` org on npmjs.com (free plan, public packages) and enable 2FA.
2. Create the GitHub repo `srinivaspalakurti-ind/sdlcopilot` (the `repository.url` in each
   `package.json` must match it, or provenance fails).
3. On npmjs.com, create a **granular access token** with read and write access to the
   `@sdlcopilot` packages and "Bypass 2FA" enabled for automation. Add it to the GitHub repo
   as the secret `NPM_TOKEN` (Settings, Secrets and variables, Actions).

## Each release
```sh
node scripts/set-version.mjs 0.1.0      # bump all packages and internal deps
npm install                             # refresh package-lock.json
npm run typecheck && npm test && npm run build
git commit -am "chore: release v0.1.0"
git tag v0.1.0
git push origin main --tags
```
The workflow re-runs typecheck, tests and build, runs `scripts/check-release.mjs` to make sure
the tag matches every package version, then publishes `@sdlcopilot/core` and
`@sdlcopilot/repo-read` (in that order).

## First publish of a new package
npm only allows the first publish of a scoped package if the scope exists. Create the org
first. If the workflow fails midway (core published, repo-read not), fix the cause and
bump to the next patch version. Published versions cannot be reused.
