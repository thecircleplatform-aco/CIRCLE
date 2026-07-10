# Admin Control Plane Rollout Checklist

## 1) Stage setup
- Set `ADMIN_EMAIL_ALLOWLIST` in `server/.env`.
- Run DB migrations by starting the server once.
- Seed first superadmin:
  - `cd server`
  - `npm run admin:seed-superadmin -- admin@email.com`

## 2) Admin web app (local)
- Standalone Expo web entry: `npm run dev:admin` (API :3009 + admin UI :5175).
- Or from repo root: `npm run dev:admin`; admin only: `npm --prefix client run admin:web`.
- Dev bypass: set `ADMIN_DEV_MODE=true` in `server/.env` so any signed-in user is superadmin (never in production).

## 3) Admin API access (stage)
- Exercise `/api/admin/*` with an admin session (curl, Postman, or the admin web app).

## 4) Verification checklist
- Non-admin login cannot access `/api/admin/me` (`403`).
- Allowlisted or role-admin login can access `/api/admin/me` (`200`).
- Superadmin-only actions reject non-superadmin (`403`).
- Every mutation appears in `/api/admin/audit-logs`.
- Feature flags + maintenance config can be changed and read back.

## 5) Production promotion
- Restrict allowlist to a small bootstrap set.
- Use DB roles (`admin`, `superadmin`) for long-term access control.
- Rotate admin credentials after initial launch.
- Monitor server logs for `x-trace-id` values from admin routes.
