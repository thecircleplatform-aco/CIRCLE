# Circle Desktop (Native C++ / WebView2)

Windows desktop app that bundles the **same Expo web export** as mobile (`client/dist/`). The C++ shell is only the window, icon, and local file serving — all UI and features live in `client/`.

## Prerequisites

- **Visual Studio 2022** with "Desktop development with C++"
- **CMake** 3.20+ on PATH
- **NuGet** CLI on PATH (ships with VS; or `winget install Microsoft.NuGet`)
- **WebView2 Runtime** (preinstalled on most Windows 10/11; [download](https://developer.microsoft.com/microsoft-edge/webview2/) if missing)
- Node.js (for Expo web bundle step)

## Commands (from repo root)

```powershell
# Bundle web only (copies client/dist → resources/web)
npm run desktop:bundle

# Bundle + compile Circle.exe
npm run desktop:native:build

# Portable folder: out/Circle/Circle.exe + resources/web/
npm run desktop:native:dist

# Dev — loads http://localhost:8005 (start npm run web first)
npm run desktop:native:dev
```

## Layout after dist

```
client/desktop-native/out/Circle/
  Circle.exe
  resources/web/index.html   # bundled Expo export
```

## Modes

| Env | Behavior |
|-----|----------|
| (default) | `https://circle.local/index.html` from bundled `resources/web/` |
| `CIRCLE_DESKTOP_DEV=1` | `http://localhost:8005` |
| `CIRCLE_DESKTOP_URL` | Custom start URL |

External http(s) links open in the default browser.

## Updates

After UI changes in `client/`, rebuild desktop:

```powershell
npm run desktop:native:dist
```

See `.cursor/rules/mobile-desktop-sync.mdc` for the full mobile ↔ desktop sync rule.

## Electron fallback

The older Electron shell in `client/desktop/` still works (`npm run desktop`). Use it for quick dev if CMake is not installed.

Bundled Electron (same web export as native):

```powershell
npm run desktop:bundle
$env:CIRCLE_DESKTOP_BUNDLED = '1'
npm run desktop:dev
```
