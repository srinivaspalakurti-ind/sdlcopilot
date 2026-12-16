# SDLCopilot

An open-source, AI-native SDLC toolkit for npm. Each stage ships as its own package.

| Package | Status | Purpose |
|---|---|---|
| `@sdlcopilot/core` | v0.0.1 | Shared types and the managed-section writer |
| `@sdlcopilot/repo-read` | v0.0.1 | Read a project and generate `CLAUDE.md`, `AGENTS.md`, `init.md` |

## repo-read

```sh
npx @sdlcopilot/repo-read init --dry-run   # preview
npx @sdlcopilot/repo-read init             # create or update the files
npx @sdlcopilot/repo-read scan             # print the detected project model (JSON)
```

Generated content sits between `<!-- sdlcopilot:start id -->` and `<!-- sdlcopilot:end id -->` markers. Re-running only rewrites those blocks, so hand-written text in the same files is kept.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build
```

## License

MIT
