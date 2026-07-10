# Circle — local dev and seeing your changes

Code changes only show up on the **runtime you refresh**. Circle is not one auto-updating app: UI (Metro / Fly web / APK), API (Node local / Fly), and caches are separate.

## Quick start (web + API)

From the repo root:

```powershell
npm run dev:clean
```

This kills anything on ports **3004** and **8005**, clears Metro with `-c`, and starts:

| Service | URL |
|---------|-----|
| Web UI | http://localhost:8005 |
| API | http://localhost:3004 |

Optional: clear Expo machine cache too:

```powershell
npm run dev:clean -- -ClearExpoCache
```

**Do not** use your Fly or production URL when testing local UI work — that bundle is whatever was last deployed.

After large UI edits: **Ctrl+Shift+R** on http://localhost:8005 (or DevTools → Application → Clear site data).

Verify API target: browser Network tab should call `http://localhost:3004` when `EXPO_PUBLIC_FORCE_LOCAL_API` is not `false` in `client/.env`.

---

## I changed X → do Y → open Z

| You changed | Run | Open / use |
|-------------|-----|------------|
| React/UI in `client/` (local web) | `npm run dev:clean` | http://localhost:8005 |
| API/routes in `server/` (local) | Restart API (included in `dev:clean`) | API http://localhost:3004/health |
| React/UI (production web) | `npm run deploy:fly:web` | Fly web app (see `client/fly.toml`) |
| API (production) | `npm run deploy:fly:api` | Fly API (see `server/.env` / fly.toml) |
| Both production UI + API | `npm run deploy:fly:all` | Deployed URLs |
| Mobile UI (daily dev) | Metro + dev client (below) | Phone/emulator via dev client |
| Mobile UI (sideload APK) | `npm run android:apk:fly` | Installed APK (rebuild required) |
| UI in `client/` (native desktop `.exe`) | `npm run desktop:native:dist` | `client/desktop-native/out/Circle/Circle.exe` |
| UI in `client/` (Electron bundled) | `npm run desktop:bundle` then `CIRCLE_DESKTOP_BUNDLED=1 npm run desktop:dev` | Bundled local web in Electron |

---

## Mobile development

### Dev client + Metro (recommended)

1. Install a **development build** once: `cd client` then `npx expo run:android` (or use the debug APK from `android:apk:fly`).
2. Start Metro with LAN so a physical phone can connect:

   ```powershell
   cd client
   npx expo start --dev-client --port 8005 --host lan
   ```

3. Open the app from the **dev client** (not a stale store build).
4. Reload after edits: shake device → Reload, or press `r` in the Metro terminal.

**If Metro is not running**, the dev client shows JS from the **last APK build** — it will look like nothing ever updates.

### Installed APK without Metro (`android:apk:fly`)

`client/.env.fly` bakes production API URLs (e.g. `https://cool-cherry-4806.fly.dev`). The APK embeds a JS snapshot until you:

1. Rebuild/install: `npm run android:apk:fly`
2. Deploy API if backend changed: `npm run deploy:fly:api`

There is **no Expo OTA** (`expo-updates`) in this project — phones do not pull new JS automatically.

### Physical device API

Set in `client/.env`:

```env
EXPO_PUBLIC_CIRCLE_API_URL=http://YOUR_LAN_IP:3004
```

Use the same Wi‑Fi as your PC. Restart Metro after changing `.env`.

---

## Production web (Fly) and PWA cache

Deploy web only:

```powershell
npm run deploy:fly:web
```

Deploy API only:

```powershell
npm run deploy:fly:api
```

If Fly reuses a stale Docker layer for web:

```powershell
$env:FLY_WEB_DEPLOY_NO_CACHE = '1'; npm run deploy:fly:web
```

### Service worker

Production web registers [`client/public/sw.js`](../client/public/sw.js). On `npm run build:web:pwa`, [`client/scripts/pwa-postbuild.js`](../client/scripts/pwa-postbuild.js) sets `CACHE_NAME` from `expo.version` in `app.json` (e.g. `circle-web-v2-0-0`) in `dist/sw.js` so each release busts old caches.

After deploy, users may need a hard refresh or the in-app **Update now** prompt ([`UpdateManager`](../client/components/web/UpdateManager.tsx)).

Local `__DEV__` web on localhost skips service-worker update checks ([`devFastWebBoot`](../client/lib/devFastBoot.ts)).

---

## Troubleshooting “old UI”

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| `Port 8005 is being used` | Old Expo still running | `npm run dev:clean` |
| Local web looks old | Wrong URL or stale tab | http://localhost:8005 + hard refresh |
| Fly web looks old | Not deployed or SW cache | `deploy:fly:web`, hard refresh / bump version in `app.json` |
| Mobile looks old | No Metro | Start Metro with `--host lan`, reload dev client |
| New UI, old API behavior | API not deployed/restarted | Local: restart server; prod: `deploy:fly:api` |
| Bundler syntax error | Metro failed | Fix compile error in terminal; restart `dev:clean` |

---

## Related scripts

| Script | Purpose |
|--------|---------|
| `npm run dev:clean` | Kill 3004/8005, start API + `web:clean` |
| `npm run dev:web+api` | Start API + web without killing ports |
| `npm run web:clean` | Expo web only, clear Metro cache |
| `npm run desktop:bundle` | Copy production web export into desktop-native bundle |
| `npm run desktop:native:dist` | Build native C++ Circle.exe with bundled UI |
| `npm run desktop:native:dev` | Launch native exe against localhost:8005 |
| `npm --prefix server run migrate` | Apply DB schema (Postgres or SQLite fallback) |
