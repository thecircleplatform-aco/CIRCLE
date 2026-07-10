# Circle production URLs (Fly.io)

| Service | URL | Health |
|---------|-----|--------|
| **Web app** (Expo PWA) | https://white-surf-6007.fly.dev | `/health` |
| **API** (Node + Socket.IO) | https://cool-cherry-4806.fly.dev | `/health` |

Alternate API hostnames (same deploy target in some orgs): `https://status.thecircleplatform.org`, `https://silent-frost-6804.fly.dev`.

## Mobile / Metro dev → production API

Copy production env into `client/.env` (gitignored):

```env
EXPO_PUBLIC_FORCE_LOCAL_API=false
EXPO_PUBLIC_CIRCLE_API_URL=https://cool-cherry-4806.fly.dev
EXPO_PUBLIC_SOCKET_URL=https://cool-cherry-4806.fly.dev
```

Restart Metro (`npm run dev:mobile`) and reload the phone (`npm run android:refresh`).

## Local API again

Copy `client/.env.dev` → `client/.env`, or set `EXPO_PUBLIC_FORCE_LOCAL_API=true` and `http://127.0.0.1:3009`.

## Deploy (requires `fly auth login`)

```bash
npm run deploy:fly:api    # server → cool-cherry-4806
npm run deploy:fly:web    # client web → white-surf-6007
npm run deploy:fly:all    # both
```

After web deploy, ensure API `CORS_ORIGINS` includes `https://white-surf-6007.fly.dev` (see `server/DEPLOY_FLY.md`).
