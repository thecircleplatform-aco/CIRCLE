# Status page static fallback

**Canonical brand files:** `brand/` at the repo root.

The API serves `/status-assets/*` from `brand/` first, then this folder.

For Fly deploys, `npm run brand:sync` copies mascots here before `fly deploy` (see `scripts/fly-deploy.ps1`).

Optional override: `CIRCLE_STATUS_MASCOT_URL`
