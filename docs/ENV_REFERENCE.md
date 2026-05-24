# Environment variable reference

**Names only** — never commit real values. Copy from `server/.env.example` → `server/.env` and `client/.env.example` → `client/.env`.

## Client (`client/.env` / Expo `extra`)

| Variable | Purpose |
|----------|---------|
| `EAS_PROJECT_ID` | Expo push / EAS project (optional local override) |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | Same, inlined by Metro |
| `EXPO_PUBLIC_CIRCLE_API_URL` | Circle REST + Socket.IO base URL |
| `EXPO_PUBLIC_SOCKET_URL` | Alias for API URL when socket host differs |
| `EXPO_PUBLIC_FORCE_LOCAL_API` | Prefer localhost API heuristic (`true` / `false`) |
| `EXPO_PUBLIC_CIRCLE_BLOG_ORIGIN` | “Read on web” / What’s new blog origin |
| `EXPO_PUBLIC_CIRCLE_WEB_APP_ORIGIN` | Share links / invite URLs for native |
| `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` | Cloudflare voice Worker root (no trailing slash) |
| `EXPO_PUBLIC_REVENUECAT_API_KEY` | RevenueCat public SDK key (`goog_` / `appl_`) |
| `EXPO_PUBLIC_REVENUECAT_DISABLED` | Disable RC (`true` / `1`) for sideload builds |
| `EXPO_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY` | Web push VAPID public key |
| `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | Alias for web push public key |

### Client — build-time only (not in `.env.example`)

Referenced in code or `app.config.js` / `app.json` `extra`:

| Variable | Purpose |
|----------|---------|
| `EXPO_PUBLIC_*` | Any above; Metro inlines at bundle time |

Server keys (**must not** appear in `EXPO_PUBLIC_*`): `DATABASE_URL`, `JWT_SECRET`, R2 keys, DeepSeek, Gemini, PayHere secrets, etc.

## Server (`server/.env`)

### Core

| Variable | Purpose |
|----------|---------|
| `NODE_ENV` | `development` / `production` |
| `PORT` | HTTP listen port (default 3004) |
| `DATABASE_URL` | PostgreSQL connection string |

### Auth & HTTP

| Variable | Purpose |
|----------|---------|
| `JWT_SECRET` | Access token signing (required in prod) |
| `JWT_REFRESH_SECRET` | Optional refresh token signing |
| `CIRCLE_JWT_SECRET` | Alias for `JWT_SECRET` |
| `PUBLIC_APP_URL` | Public API origin for emails/links |
| `PUBLIC_API_URL` | Presigned proxy / upload host override |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `FORCE_HTTPS` | Reject non-HTTPS (except localhost) |
| `PUBLIC_HOMEPAGE_CONFIG_JSON` | Marketing homepage JSON override |
| `ADMIN_EMAIL_ALLOWLIST` | Bootstrap admin emails (comma-separated) |
| `CIRCLE_STATUS_PAGE_HOST` | Extra hostname for public status page |
| `CIRCLE_STATUS_MASCOT_URL` | Status page mascot image URL |

### Cloudflare R2

| Variable | Purpose |
|----------|---------|
| `R2_ACCOUNT_ID` | R2 account |
| `R2_ACCESS_KEY_ID` | S3-compatible access key |
| `R2_SECRET_ACCESS_KEY` | S3-compatible secret |
| `R2_BUCKET_NAME` | Bucket name |
| `R2_PUBLIC_BASE_URL` | Public CDN base (no trailing slash) |
| `R2_UPLOAD_TOKEN_SECRET` | HMAC for `/api/r2/proxy-upload` tokens |

### AI

| Variable | Purpose |
|----------|---------|
| `DEEPSEEK_API_KEY` | DeepSeek API key |
| `DEEPSEEK_KEY` | Alias |
| `DEEPSEEK_TIMEOUT_MS` | Request timeout |
| `DEEPSEEK_TRANSLATE_MODEL` | Translation model id |
| `DEEPSEEK_COMPANION_MODEL` | Companion / polish model id |
| `GEMINI_API_KEY` | Google Gemini |
| `GOOGLE_API_KEY` | Alias |
| `GOOGLE_GEMINI_API_KEY` | Alias |
| `GEMINI_MODEL` | Model id (default `gemini-2.0-flash`) |
| `GEMINI_TIMEOUT_MS` | Request timeout |

### Realtime voice

| Variable | Purpose |
|----------|---------|
| `REALTIME_VOICE_WORKER_URL` | Worker root URL (server → client features) |
| `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` | Alias read by server `envConfig` |

### Email (optional)

| Variable | Purpose |
|----------|---------|
| `SMTP_HOST` | SMTP host |
| `SMTP_PORT` | SMTP port |
| `SMTP_SECURE` | TLS (`true` / `false`) |
| `SMTP_USER` | SMTP user |
| `SMTP_PASS` | SMTP password |
| `SMTP_FROM` | From header |

### PayHere (Sri Lanka shop)

| Variable | Purpose |
|----------|---------|
| `PAYHERE_MERCHANT_ID` | Merchant id |
| `PAYHERE_MERCHANT_SECRET` | Signing secret |
| `PAYHERE_SANDBOX` | Sandbox mode |
| `PAYHERE_NOTIFY_URL` | Webhook notify URL |
| `PAYHERE_RETURN_URL` | Return URL |
| `PAYHERE_CANCEL_URL` | Cancel URL |

## Ignored local files (not committed)

See root `.gitignore`: `client/.env`, `client/.env.dev`, `client/.env.fly`, `client/.env.pre-release.bak`, `server/.env`, etc.
