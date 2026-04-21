# Admin Control Plane Rollout Checklist

## 1) Stage setup
- Set `ADMIN_EMAIL_ALLOWLIST` in `server/.env`.
- Run DB migrations by starting the server once.
- Seed first superadmin:
  - `cd server`
  - `npm run admin:seed-superadmin -- admin@email.com`

## 2) Admin API access (stage)
- The standalone admin web app (`apps/admin`) is no longer in this repo.
- Exercise `/api/admin/*` with an admin session (curl, Postman, or your own tooling).

## 3) Verification checklist
- Non-admin login cannot access `/api/admin/me` (`403`).
- Allowlisted or role-admin login can access `/api/admin/me` (`200`).
- Superadmin-only actions reject non-superadmin (`403`).
- Every mutation appears in `/api/admin/audit-logs`.
- Feature flags + maintenance config can be changed and read back.

## 4) Production promotion
- Restrict allowlist to a small bootstrap set.
- Use DB roles (`admin`, `superadmin`) for long-term access control.
- Rotate admin credentials after initial launch.
- Monitor server logs for `x-trace-id` values from admin routes.
