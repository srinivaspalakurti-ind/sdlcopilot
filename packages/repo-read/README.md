# @sdlcopilot/repo-read

Read a project and generate or update `CLAUDE.md`, `AGENTS.md`, `init.md` and `docs/architecture.md` (a Mermaid module diagram).

```sh
npx @sdlcopilot/repo-read init --dry-run   # preview
npx @sdlcopilot/repo-read init             # create or update the files
npx @sdlcopilot/repo-read check            # exit 1 if the files are missing or stale (use in CI)
npx @sdlcopilot/repo-read diagram          # print the module diagram as Mermaid
npx @sdlcopilot/repo-read scan             # print the detected project model (JSON)
```

The diagram is built from import statements in JavaScript and TypeScript files. Modules are workspace packages, `src/<dir>` folders, or top-level folders. Test files are skipped. Imports are found with regular expressions, so an import-like string inside a comment can add a false edge.

Generated content sits between `<!-- sdlcopilot:start id -->` and `<!-- sdlcopilot:end id -->` markers. Re-running only rewrites those blocks, so hand-written text in the same files is kept.

Part of [SDLCopilot](https://github.com/srinivaspalakurti-ind/sdlcopilot). MIT licensed.
