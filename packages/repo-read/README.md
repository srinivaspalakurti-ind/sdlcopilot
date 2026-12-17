# @sdlcopilot/repo-read

Read a project and generate or update `CLAUDE.md`, `AGENTS.md`, `init.md` and `docs/architecture.md` (a Mermaid module diagram).

```sh
npx @sdlcopilot/repo-read init --dry-run   # preview
npx @sdlcopilot/repo-read init             # create or update the files
npx @sdlcopilot/repo-read check            # exit 1 if the files are missing or stale (use in CI)
npx @sdlcopilot/repo-read diagram          # print the module diagram as Mermaid
npx @sdlcopilot/repo-read scan             # print the detected project model (JSON)
```

## LLM enrichment (optional)

By default `repo-read` only reports facts it can detect. With `--llm` it also asks a model to write a project summary, one-line module purposes and contributor conventions.

```sh
npx @sdlcopilot/repo-read init --llm --dry-run   # list the files that would be sent; no call, no key needed
export ANTHROPIC_API_KEY=...
npx @sdlcopilot/repo-read init --llm             # call the model, save and use the result
```

- **Opt-in.** Nothing leaves your machine unless you pass `--llm`.
- **What is sent.** The detected facts, the README, build and CI config (`package.json`, `tsconfig*.json`, lint config, up to 2 workflow files), entrypoints, and up to 5 key files per module (at most 2 of them entry files), capped at about 60k characters. Files named like `.env`, `*.pem`, `id_rsa` or `secrets.*` are never sent, and tokens and passwords found in the sent text are replaced with `[REDACTED]`. Redaction is best effort, so read the `--dry-run` list first.
- **Every claim cites files, but a citation is not proof.** Statements that cite no file that was actually sent, or name an unknown module, are dropped. That only shows the cited files exist and were seen by the model. It does not show that they support the claim, so read the cited file when a statement matters.
- **Gateways.** Behind a proxy, set `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN` (sent as a bearer token) instead of `ANTHROPIC_API_KEY`. `ANTHROPIC_MODEL` selects the model.
- **Cached.** The result is saved to `.sdlcopilot/enrichment.json`. Plain `init` and `check` reuse it and never call a model, so CI stays deterministic and free. A repeat `--llm` run with unchanged input makes no call (use `--force` to override).
- **Labelled.** Generated text says which model wrote it and from which files.
- **Providers.** `--provider anthropic` (the default; model `--model` or `REPO_READ_MODEL`, endpoint `ANTHROPIC_BASE_URL`). The provider interface is small, so others can be added.

## How the diagram is built

The diagram is built from import statements in JavaScript and TypeScript files. Modules are workspace packages, `src/<dir>` folders, or top-level folders. Test files are skipped. Imports are found with regular expressions, so an import-like string inside a comment can add a false edge.

Generated content sits between `<!-- sdlcopilot:start id -->` and `<!-- sdlcopilot:end id -->` markers. Re-running only rewrites those blocks, so hand-written text in the same files is kept.

Part of [SDLCopilot](https://github.com/srinivaspalakurti-ind/sdlcopilot). MIT licensed.
