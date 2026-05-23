# Deploy Circle backend on Fly.io

Use this when you are on a **new Fly.io account** (or a new app). All Fly config for this repo lives under `server/` (`fly.toml`, `Dockerfile`).

## 0) Troubleshooting: backend 502 / “trial has ended”

Symptoms: `https://cool-cherry-4806.fly.dev` or `white-surf-6007` return **502**; `fly deploy` errors with **trial has ended**.

Cause: Fly **suspended** machines on the personal trial org. Production may still be up on other hostnames:

| Role | Healthy URL (check `/health` or `/`) |
|------|--------------------------------------|
| API | `https://status.thecircleplatform.org` |
| API (fly.dev) | `https://silent-frost-6804.fly.dev` |
| Expo web | `https://circle-expo-web.fly.dev` |

Fix:

1. Add a payment method: <https://fly.io/trial>
2. `fly auth login` with the org that owns **production** apps (not only `personal` trial apps).
3. From repo root: `.\scripts\fly-preflight.ps1` then `npm run deploy:fly:all`
4. Restart API machines after deploy (restarts Gemini/DeepSeek in-process):  
   `cd server && fly apps restart`

Region: both `server/fly.toml` and `client/fly.toml` use **`sin` (Singapore)** — best Fly edge for Sri Lanka; reasonable for China (Fly has no mainland region; `hkg` is optional second region if you scale multi-region).

## 1) Prerequisites

- Install Fly CLI: <https://fly.io/docs/hands-on/install-flyctl/>
- Login:

```bash
fly auth login
```

## 2) App name

Edit `server/fly.toml` and set `app = "..."` to a **globally unique** name (Fly will error if it is taken).

Alternatively, create an app first and copy its name into `fly.toml`:

```bash
cd server
fly apps create your-unique-app-name
```

## 3) First-time launch (optional)

If you do not already have a Fly app wired to this folder:

```bash
cd server
fly launch --no-deploy --copy-config --name your-unique-app-name
```

Review `fly.toml`, then set secrets and deploy (next steps).

## 4) Required secrets

Run from the `server` directory (where `fly.toml` is):

```bash
cd server
fly secrets set \
  NODE_ENV=production \
  DATABASE_URL="postgresql://..." \
  JWT_SECRET="at-least-16-chars-random" \
  CORS_ORIGINS="https://your-client.example.com,http://localhost:8081"
```

Strongly recommended for HTTPS and correct links (use your **public** API hostname — Fly `*.fly.dev` or a custom domain):

```bash
fly secrets set FORCE_HTTPS=true PUBLIC_APP_URL="https://status.thecircleplatform.org"
```

Set the HTTP port the Node process listens on (must match `internal_port` in `fly.toml`, usually **8080**):

```bash
fly secrets set PORT=8080
```

(`FORCE_HTTPS` stays on for browsers; `/health` is exempt so Fly’s internal checks succeed.)

Presigned / proxy URLs should use the same host browsers use to reach the API:

```bash
fly secrets set PUBLIC_API_URL="https://status.thecircleplatform.org"
```

Optional refresh token signing key:

```bash
fly secrets set JWT_REFRESH_SECRET="another-long-random-string"
```

### R2 (uploads)

All five must be set together, or R2 stays off (see `server/.env.example`):

```bash
fly secrets set \
  R2_ACCOUNT_ID="..." \
  R2_ACCESS_KEY_ID="..." \
  R2_SECRET_ACCESS_KEY="..." \
  R2_BUCKET_NAME="..." \
  R2_PUBLIC_BASE_URL="https://..."
```

### Email (optional)

```bash
fly secrets set \
  SMTP_HOST="..." \
  SMTP_PORT=587 \
  SMTP_SECURE=false \
  SMTP_USER="..." \
  SMTP_PASS="..." \
  SMTP_FROM="Circle <noreply@example.com>"
```

### DeepSeek (optional)

```bash
fly secrets set DEEPSEEK_API_KEY="sk-..."
```

### Google Gemini (Circle AI companion + AI Support photo turns)

The API reads **`GEMINI_API_KEY`** server-side — never expose it via `EXPO_PUBLIC_*`.

```bash
cd server
fly secrets set GEMINI_API_KEY="your-google-ai-studio-key"
```

Optional overrides:

```bash
fly secrets set GEMINI_MODEL="gemini-2.0-flash" GEMINI_TIMEOUT_MS=60000
```

Aliases the server accepts: **`GOOGLE_API_KEY`** or **`GOOGLE_GEMINI_API_KEY`** (same as `GEMINI_API_KEY`; first non-empty wins).

### Realtime voice Worker URL (public origin)

Clients normally use **`EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL`** at build time. You can store the **same HTTPS origin** on the Fly **API** app so it is centralized and exposed at **`GET /api/public/client-features`** (optional for apps that fetch overrides).

Prefer this name:

```bash
cd server
fly secrets set REALTIME_VOICE_WORKER_URL="https://your-worker.workers.dev"
```

Or copy-paste from your Expo env (accepted as an alias):

```bash
fly secrets set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL="https://your-worker.workers.dev"
```

No trailing slash. This value is **not** a Gemini secret; it is the public Worker root.

To set **Gemini + voice** in one line (PowerShell / bash):

```bash
fly secrets set GEMINI_API_KEY="..." REALTIME_VOICE_WORKER_URL="https://....workers.dev"
```

## 5) Database schema (migrations)

Schema is defined in `db.js` (`runMigrations()`). It is **idempotent** (safe to run many times).

| When it runs | What happens |
|--------------|----------------|
| **`fly deploy`** | `[deploy].release_command` runs `node scripts/run-migrations.js` **before** new machines receive traffic. If this fails, the deploy rolls back. |
| **`node server.js` / `npm start`** | `initDb()` calls `runMigrations()` on startup, so a running server always picks up new DDL after a restart. |

**Manual run** (local or any host with `DATABASE_URL`):

```bash
cd server
npm run migrate
```

Recent additions include **`user_call_prefs`** (DM/WebRTC call settings: `GET`/`PATCH` `/api/me/call-prefs`).

## 6) Deploy

From repo root (PowerShell):

```powershell
.\scripts\fly-deploy.ps1
```

Or manually:

```bash
cd server
fly deploy --ha=false
```

## 7) Verify

- `https://<app>.fly.dev/` — status page (`Circle Backend Online`)
- `https://<app>.fly.dev/health`
- With a custom domain (example: `status.thecircleplatform.org`): same paths on `https://status.thecircleplatform.org/health`

## 8) Custom domain on Fly

Example hostname: **`status.thecircleplatform.org`** → same Fly app as in `server/fly.toml`.

1. **DNS** (at your registrar or Cloudflare): point the hostname at Fly, usually a **CNAME** to `<your-app>.fly.dev` (see `fly certs show` after step 2 for the exact target Fly expects).

2. **Request a certificate** (from `server/`):

```bash
cd server
fly certs create status.thecircleplatform.org
```

Wait until `fly certs show` reports **Ready** (DNS must propagate first).

3. **Secrets** — set public URLs to the custom host so emails and R2 proxy links stay correct:

```bash
fly secrets set \
  PUBLIC_APP_URL="https://status.thecircleplatform.org" \
  PUBLIC_API_URL="https://status.thecircleplatform.org"
```

4. **CORS** — `CORS_ORIGINS` must list every browser origin that calls this API (admin UI, Expo web, marketing site). Add or keep `http://localhost:5175` (etc.) for local dev.

## 9) WebSocket signaling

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

## 10) Leaving an old Fly account

There is nothing app-specific stored in git besides the placeholder `app` name in `server/fly.toml`. On the machine you used before, you can remove old state if needed:

- `fly auth logout`
- Delete `%USERPROFILE%\.fly` (Windows) only if you want a fully clean CLI config — you will need to `fly auth login` again.
