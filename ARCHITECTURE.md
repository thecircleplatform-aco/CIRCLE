# Circle — Architecture (overview)

Circle is an Expo (React Native) client + Node.js API monorepo. This file is the **entry point**; the full product and migration plan lives in **[docs/PRODUCT_ARCHITECTURE.md](docs/PRODUCT_ARCHITECTURE.md)**.

**WhatsApp-style folder tree (what you should see in the IDE):** [docs/WHATSAPP_STYLE_LAYOUT.md](docs/WHATSAPP_STYLE_LAYOUT.md)

## Runtime today

| Layer | Location | Role |
|-------|----------|------|
| Client | `client/` | Expo app (iOS, Android, web/PWA) |
| API | `server/` | Express + Socket.IO + PostgreSQL |
| Realtime voice | Cloudflare Worker | WebRTC / RealtimeKit broker (URL via env) |
| Media | Cloudflare R2 | Presigned uploads + public CDN base |

## Target client layout (`client/src/`)

Feature modules: `auth/`, `chats/`, `rooms/`, `drops/`, `explore/`, `settings/`, `calls/` (in progress), plus **`admin/`** and **`monetization/`** (or `premium/`) as **separate trees**. Cross-cutting UI lives in `shared/` only.

Legacy screens under `client/screens/` and components under `client/components/` are migrated incrementally; see [client/src/README.md](client/src/README.md).

## Target server layout

Thin `server.js` bootstrap; domain logic moves to `routes/` (auth, chats, explore, admin, billing). Admin RBAC stays isolated from consumer APIs (`adminRoutes.js` → `admin/` module).

## Rules of thumb

- **Thin screens** — orchestration and navigation only.
- **Services** — HTTP and Socket.IO; no UI imports.
- **Feature boundaries** — no `admin/` → consumer feature imports; consumer code must not import admin screens.
- **Monetization** — client hints only; entitlements validated on the server.

## Related docs

- [docs/PRODUCT_ARCHITECTURE.md](docs/PRODUCT_ARCHITECTURE.md) — roadmap, admin/monetization split, phased plan, multi-agent map
- [docs/ENV_REFERENCE.md](docs/ENV_REFERENCE.md) — environment variable names (no secrets)
- [docs/architecture/SystemArchitecture.md](docs/architecture/SystemArchitecture.md) — runtime topology and data flows
- [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md) — local dev setup

## Branch / backup

Active work: **`v2.1.0`**. Backup remote: `backup-origin` → [CIRCLE-EXPO-v2.0.0-backup](https://github.com/thecircleplatform-aco/CIRCLE-EXPO-v2.0.0-backup).
