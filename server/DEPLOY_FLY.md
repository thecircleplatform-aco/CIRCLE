# Deploy Circle backend on Fly.io

## 1) Prerequisites

- Install Fly CLI: <https://fly.io/docs/hands-on/install-flyctl/>
- Login:

```bash
fly auth login
```

## 2) Set app name

Edit `fly.toml`:

- `app = "circle-backend"` -> your unique app name.

## 3) Set required secrets

Run from repo root:

```bash
fly secrets set \
  DATABASE_URL="..." \
  JWT_SECRET="..." \
  JWT_REFRESH_SECRET="..." \
  CORS_ORIGINS="https://your-web-app.example.com" \
  R2_ACCOUNT_ID="..." \
  R2_BUCKET="..." \
  R2_ACCESS_KEY_ID="..." \
  R2_SECRET_ACCESS_KEY="..." \
  R2_PUBLIC_BASE_URL="https://..." \
  MAIL_FROM="..." \
  SMTP_URL="..."
```

Optional:

- `FORCE_HTTPS=true`
- `PUBLIC_APP_URL=https://<your-fly-domain>`

## 4) Deploy

```bash
fly launch --no-deploy
fly deploy
```

## 5) Verify

- `https://<app>.fly.dev/` -> status page (`Circle Backend Online`)
- `https://<app>.fly.dev/health`
- Authenticated `POST /api/voice-rooms/test/ensure` creates/joins `AI Circle Test Room`

## 6) WebSocket signaling

Use namespace: `/voice`

Events:

- `voice:join_room` `{ roomId }`
- `voice:leave_room` `{ roomId }`
- `voice:mute` `{ roomId, muted }`
- `voice:signal` `{ roomId, toSocketId, signalType: "offer"|"answer"|"ice-candidate", payload }`

Server emits:

- `voice:presence`
- `voice:participant_muted`
- `voice:signal`
