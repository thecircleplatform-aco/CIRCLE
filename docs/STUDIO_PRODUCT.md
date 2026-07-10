# Circle Studio — product overview

## Phases (complete)

| Phase | Focus | Status |
|-------|--------|--------|
| **0** | Scaffold, sandbox API, Dev Portal | Done |
| **1** | Panels, DevKit, preview, submit → review → Team credit | Done |
| **2** | Logic hooks (`*.circlehook.json`), compile on approve | Done |
| **3** | Circle AI panel, extensions catalog, merge queue | Done |

## Circle Studio desktop

Cursor-like IDE with:

- **Live preview** — Expo web embedded on launch (`:5181`)
- **Monaco editor** — UI + hook files from DevKit workspace
- **VS Code workbench shell** — real tabs, terminal, command palette via VS Code `serve-web` (Windows) / OpenVSCode Server (Linux)
- **Circle Studio extension** — DevKit explorer, live preview panel, Circle AI chat, submit, update files
- **Bundled frontend only** — `expo export` into `Studio/runtime/preview/dist`; never Metro / `client/` at runtime
- **Program Files install** — NSIS installer to `C:\Program Files\Circle Studio\`; user data in `%LOCALAPPDATA%\Circle Studio\`
- **Sandbox** — SQLite fake DB on `:3010`
- **Submit** — changeset diff → review → Team page + merge queue

### Ports

| Service | Port |
|---------|------|
| Sandbox API | 3010 |
| Dev Portal | 5180 |
| Live preview | 5181 |

### Sandbox logins

| Role | Email | Password |
|------|-------|----------|
| Contributor | `demo@circle.local` | `studio-demo` |
| Reviewer | `admin@circle.local` | `studio-demo` |

### Commands

```bash
npm run dev:studio      # API + Dev Portal
npm run studio:electron # Desktop IDE
npm run studio          # Packaged Circle Studio.exe
```

## Phase 2 — hooks

Contributors edit `workspace/hooks/*.circlehook.json`. On approve, `hookCompiler.js` validates and compiles hooks into internal manifests (backend source stays secret).

## Phase 3 — AI + merge

- **Circle AI** — studio-specific assistant in right panel
- **Extensions** — `GET /api/studio/extensions` (T1/T2/T3 tiers)
- **Merge queue** — approved submissions → `Studio/.data/merge-queue/` for Circle team

## Legal (summary)

- DevKit is licensed, not open source
- Contributors grant Circle rights to ship approved changes
