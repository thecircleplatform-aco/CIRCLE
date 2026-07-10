# Ghost Security — client hooks (future)

Planned integrations for **Circle Admin** and **Circle Admin Secure**:

- **Lockdown screen** — when API returns `ghost_shield_active` or session is revoked
- **Decoy dashboard** — show fake metrics if admin session fingerprint mismatch (optional)
- **Status panel** — read `GET /api/admin/ghost-security/status` (superadmin)

Do **not** ship client code that intentionally overheats or damages devices. Server-side tarpits and decoy exports already waste attacker time safely.

Wire from `AdminSecureApp` or `AdminWebDashboardScreen` when ready.
