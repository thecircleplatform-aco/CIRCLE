# Ghost Security

Reusable admin-protection layer for Circle. **Ghost** detects probes, traps scanners, slows attackers (tarpit), serves decoy data, and blocks repeat offenders — so real admin data stays behind auth.

> **Important:** Ghost does **not** hack back or intentionally damage anyone's computer. That is illegal and not possible from a normal web API. "Fighting back" here means **wasting attacker time**, **blocking access**, **logging incidents**, and **serving fake exports** so stolen honeypot data is useless.

## Folder layout

```
ghost-security/
  index.js                 # Public API — wire into server or admin tools
  config.js                # Env-driven settings
  lib/
    clientKey.js           # Client IP from request
    threatScore.js         # Per-IP threat points
    blocklist.js           # Temporary IP blocks
    events.js              # In-memory security event log
    tarpit.js              # Progressive delays for suspects
    decoyResponses.js      # Fake admin payloads (honeypot bait)
  middleware/
    probeGuard.js          # Early global probe detection
    adminShield.js         # Perimeter around /api/admin
  routes/
    honeypotRoutes.js      # Fake admin endpoints (traps)
  client/
    README.md              # Future Admin UI trap / lockdown hooks
```

## Enable on the API server

Ghost is wired in `server/server.js`. Set in `server/.env`:

```env
GHOST_SECURITY_ENABLED=true
# Optional tuning:
# GHOST_SECURITY_BLOCK_THRESHOLD=120
# GHOST_SECURITY_TARPIT_BASE_MS=800
# GHOST_SECURITY_TARPIT_MAX_MS=12000
# GHOST_SECURITY_BLOCK_DURATION_MS=3600000
```

## How Ghost "fights back" (defensive)

| Behavior | What happens |
|----------|----------------|
| **Probe guard** | Scans for `/wp-admin`, `/.env`, `/phpmyadmin`, etc. → threat points |
| **Honeypots** | Fake `/api/admin/db-export`, `/api/internal/users-dump` → decoy JSON + tarpit |
| **Admin shield** | Failed or missing auth on `/api/admin` → score + eventual IP block |
| **Tarpit** | High-score IPs get slower responses (wastes script time) |
| **Blocklist** | Repeat offenders get `403 ghost_shield_active` for 1 hour (configurable) |
| **Events** | Ring buffer of incidents for admin dashboards / future alerts |

## Future use

- **Circle Admin** — Security tab reading `GET /api/admin/ghost-security/status` (superadmin)
- **Circle Admin Secure** — client trap UI under `ghost-security/client/`
- **Redis** — swap in-memory blocklist/scores for multi-instance Fly deploys
- **Webhooks** — alert ops on `lockdown` or honeypot hits

## API (programmatic)

```js
const ghost = require('../ghost-security');

ghost.isEnabled();
ghost.recordThreat(ip, 'admin_probe', 40, { path: '/api/admin' });
ghost.isBlocked(ip);
ghost.getSecuritySnapshot();
```
