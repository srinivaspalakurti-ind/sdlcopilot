# @sdlcopilot/repo-read

Read a project and generate or update `CLAUDE.md`, `AGENTS.md` and `init.md`.

```sh
npx @sdlcopilot/repo-read init --dry-run   # preview
npx @sdlcopilot/repo-read init             # create or update the files
npx @sdlcopilot/repo-read scan             # print the detected project model (JSON)
```

Generated content sits between `<!-- sdlcopilot:start id -->` and `<!-- sdlcopilot:end id -->` markers. Re-running only rewrites those blocks, so hand-written text in the same files is kept.

Part of [SDLCopilot](https://github.com/srinivaspalakurti-ind/sdlcopilot). MIT licensed.
