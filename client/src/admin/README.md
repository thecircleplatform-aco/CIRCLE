# Admin module (`client/src/admin`)

Operator dashboards, web CMS controls, and circle-admin tooling live here.

## Standalone web app

Admin runs as a **separate Expo web entry** (not inside the main Circle app on :8005):

- Entry: `client/AdminApp.js` via `EXPO_PUBLIC_ADMIN_APP=1`
- Local URL: http://localhost:5175/admin
- Start: `npm run dev:admin` (repo root) or `npm --prefix client run admin:web`
- Dev superadmin: `ADMIN_DEV_MODE=true` in `server/.env` (any signed-in user)

## Layout

- `screens/` — admin UI surfaces (web control tabs, registry panels, etc.)
- `components/` — admin-only presentational pieces
- `services/` — admin API clients and data helpers
- `navigation/` — admin route/slug helpers

## Boundary rules

1. **No chats/rooms internals** — Do not import from `src/chats/**`, `src/rooms/**`, or their legacy `screens/tabs` chat/room implementations. Use shared APIs (`lib/adminApi`, `lib/api`, `src/shared/**`) or explicit public hooks the feature exposes.
2. **Prefer `lib/adminApi`** for server calls until admin services are split out of `lib/`.
3. **Legacy paths stay thin** — `client/screens/admin/**` should re-export from `src/admin` during migration so `App.js` and existing imports keep working.
4. **Shared is OK** — `src/shared/**`, theme tokens, and cross-app utilities are allowed.
5. **Outward imports** — App shell and settings may import from `src/admin` or legacy re-export paths; admin must not depend on consumer settings screens.

## Migration status

- `AdminWebFaqScreen`, `AdminWebPostsListScreen` — implementation in `src/admin/screens`; legacy paths re-export.
