# Circle Desktop (Electron)

Opens the **same web app** as the browser / Fly deploy. Mobile APK is separate; this is Windows/Mac/Linux shell only.

## Time to get running

| Step | Rough time |
|------|------------|
| `npm install` in this folder (first time) | 3–8 min |
| `npm run desktop:dev` (with `npm run web` in another terminal) | 1 min |
| `npm run desktop` (production Fly URL) | instant |
| `npm run desktop:dist` (portable `.exe`) | 10–20 min first build |

## Windows taskbar icon

`electron .` always shows the **Electron atom** on the taskbar (Windows uses `electron.exe`).

`npm run desktop` builds once, then launches **`release/win-unpacked/Circle.exe`** with the **Circle** icon embedded.

## Commands (from repo root)

```powershell
# Production — branded Circle.exe → Fly web app
npm run desktop

# Dev — loads http://localhost:8005 (start web first: npm run web); taskbar may still show Electron
npm run desktop:dev

# Windows portable exe → client/desktop/release/
npm run desktop:dist
```

## Custom URL

```powershell
$env:CIRCLE_DESKTOP_URL = 'http://localhost:8005'
npm run desktop
```

## Updates

- **UI/features:** deploy web (`npm run deploy:fly:web`) — desktop users get changes on next app open (no new `.exe` required if you use the Fly URL).
- **Bundled UI:** `npm run desktop:bundle` then relaunch, or set `CIRCLE_DESKTOP_BUNDLED=1` for local bundle.
- **Electron shell only:** rebuild `npm run desktop:dist`.
