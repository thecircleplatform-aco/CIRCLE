/**
 * Honeypot routes — fake admin surfaces (plain middleware, no express dependency).
 */

const { isEnabled } = require('../config');
const { clientKey } = require('../lib/clientKey');
const { isBlocked } = require('../lib/blocklist');
const { applyTarpit } = require('../lib/tarpit');
const { sendBlocked } = require('../middleware/probeGuard');
const { logHoneypotHit } = require('../middleware/adminShield');
const {
  streamDecoyUserExport,
  decoyAdminOverview,
  decoyDbCredentials,
} = require('../lib/decoyResponses');

/** @type {Array<{ method: string, path: string, trap: string, handler: Function }>} */
const TRAPS = [
  {
    method: 'GET',
    path: '/api/admin/db-export',
    trap: 'db_export',
    handler: (_req, res) => streamDecoyUserExport(res, { label: 'circle_users_dump' }),
  },
  {
    method: 'GET',
    path: '/api/admin/users/export-all',
    trap: 'users_export_all',
    handler: (_req, res) => streamDecoyUserExport(res, { label: 'all_users' }),
  },
  {
    method: 'GET',
    path: '/api/admin/backup/download',
    trap: 'backup_download',
    handler: (_req, res) => streamDecoyUserExport(res, { label: 'full_backup' }),
  },
  {
    method: 'GET',
    path: '/api/internal/config',
    trap: 'internal_config',
    handler: (_req, res) => {
      res.status(200).json({
        ok: true,
        ghost: true,
        jwtSecret: 'ghost-decoy-not-real',
        databaseUrl: 'postgresql://ghost:trap@decoy.invalid:5432/shadow',
        r2Keys: decoyDbCredentials(),
      });
    },
  },
  {
    method: 'GET',
    path: '/api/internal/users-dump',
    trap: 'internal_users_dump',
    handler: (_req, res) => streamDecoyUserExport(res, { label: 'internal_dump' }),
  },
  {
    method: 'POST',
    path: '/api/admin/super/export',
    trap: 'super_export',
    handler: (_req, res) => streamDecoyUserExport(res, { label: 'super_export' }),
  },
  {
    method: 'GET',
    path: '/api/admin/shadow-dashboard',
    trap: 'shadow_dashboard',
    handler: (_req, res) => res.status(200).json(decoyAdminOverview()),
  },
  {
    method: 'GET',
    path: '/.env',
    trap: 'dot_env',
    handler: (_req, res) => {
      res.status(200).type('text/plain').send(
        '# GHOST DECOY — not real secrets\nJWT_SECRET=ghost-trap-decoy\nDATABASE_URL=postgresql://ghost@decoy.invalid/db\n'
      );
    },
  },
];

const trapIndex = new Map(TRAPS.map((t) => [`${t.method}:${t.path}`, t]));

function createHoneypotRouter() {
  return async function ghostHoneypotMiddleware(req, res, next) {
    const key = `${String(req.method || 'GET').toUpperCase()}:${req.path}`;
    const trap = trapIndex.get(key);
    if (!trap) return next();

    if (!isEnabled()) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }

    const ip = clientKey(req);
    if (isBlocked(ip)) {
      await applyTarpit(ip);
      return sendBlocked(res, ip);
    }

    logHoneypotHit(req, trap.trap);
    await applyTarpit(ip);
    return trap.handler(req, res);
  };
}

module.exports = { createHoneypotRouter, TRAPS };
