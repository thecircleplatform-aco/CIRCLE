# Circle Admin Desktop (Native C++ / WebView2)

Windows desktop app for platform operators. Bundles the **AdminApp** web export locally — login + full admin dashboard. Separate from `Circle.exe` (consumer chat).

## Prerequisites

- **Visual Studio 2022** with "Desktop development with C++"
- **CMake** 3.20+ on PATH
- **NuGet** CLI on PATH
- **NSIS** (for installer only) — [download](https://nsis.sourceforge.io/Download)
- **WebView2 Runtime** (preinstalled on most Windows 10/11)
- Node.js

## Commands (from repo root)

```powershell
# Admin web bundle only
npm run admin:bundle

# Bundle + compile CircleAdmin.exe
npm run admin:native:build

# Portable folder: out/CircleAdmin/CircleAdmin.exe + resources/web/
npm run admin:native:dist

# NSIS installer (Program Files, Start Menu, uninstaller)
npm run admin:native:installer
# → client/admin-native/release/CircleAdmin-Setup-<version>-x64.exe

# Launch built app (kills any running CircleAdmin, then opens bundled exe)
npm run admin:native:dev

# Dev shell — loads http://localhost:5175 (run npm run dev:admin first)
npm run admin:native:metro
```

## Agent / dev workflow

After **any** admin UI change in `client/` (screens, styles, `AdminApp.js`):

```powershell
npm run admin:bundle
npm run admin:native:dev
```

`admin:native:dev` stops any running `CircleAdmin` process and relaunches so you always see the latest bundle.

For C++ shell-only changes: `npm run admin:native:dist` then `npm run admin:native:dev`.

## Layout after dist

```
client/admin-native/out/CircleAdmin/
  CircleAdmin.exe
  resources/web/index.html   # bundled AdminApp export
```

## Modes

| Env | Behavior |
|-----|----------|
| (default) | `http://circle-admin.local/admin` from bundled `resources/web/` |
| `CIRCLE_ADMIN_DEV=1` | `http://localhost:5175/admin` |
| `CIRCLE_ADMIN_URL` | Custom start URL |

External http(s) links open in the default browser.

## Auth

Uses the same API as web admin: `POST /api/auth/login` then `GET /api/admin/me` (superadmin required). Seed: `npm run admin:seed -- <email> superadmin`.

## Updates

After admin UI changes in `client/`:

```powershell
npm run admin:native:installer
```

Distribute `client/admin-native/release/CircleAdmin-Setup-*.exe` to operators.
