# sdlcopilot-monorepo: Architecture

<!-- sdlcopilot:start diagram -->
## Module diagram

```mermaid
flowchart LR
  n0["(root)<br/>1 file"]
  n1["packages/core<br/>3 files"]
  n2["packages/repo-read<br/>9 files"]
  n3["scripts<br/>2 files"]
  n2 -->|6| n1
```

Arrows point from the importing module to the imported one. A number is the count of import statements.
<!-- sdlcopilot:end diagram -->

<!-- sdlcopilot:start modules -->
## Modules

| Module | Files | Imports from |
|---|---|---|
| `(root)` | 1 | - |
| `packages/core` | 3 | - |
| `packages/repo-read` | 9 | `packages/core` |
| `scripts` | 2 | - |
<!-- sdlcopilot:end modules -->
