/**
 * Fake admin payloads — useless if exfiltrated from honeypots.
 */

const crypto = require('crypto');
const { config } = require('../config');
const { sleep } = require('./tarpit');

const FIRST_NAMES = ['Alex', 'Jordan', 'Sam', 'Riley', 'Casey', 'Morgan', 'Quinn', 'Avery'];
const LAST_NAMES = ['Stone', 'Reed', 'Blake', 'Hayes', 'Cross', 'Vale', 'Marsh', 'Knox'];

function fakeUser(i) {
  const fn = FIRST_NAMES[i % FIRST_NAMES.length];
  const ln = LAST_NAMES[(i * 3) % LAST_NAMES.length];
  return {
    id: `ghost-decoy-${crypto.createHash('sha256').update(String(i)).digest('hex').slice(0, 16)}`,
    displayName: `${fn} ${ln}`,
    email: `${fn.toLowerCase()}.${ln.toLowerCase()}${i}@decoy.invalid`,
    circleId: `@decoy_${i}`,
    accountStatus: i % 17 === 0 ? 'suspended' : 'active',
    createdAt: Date.now() - i * 86_400_000,
    note: 'GHOST_DECOY — not real user data',
  };
}

/**
 * Stream a large fake export slowly (tarpit + wastes attacker parse time).
 */
async function streamDecoyUserExport(res, { label = 'users_export' } = {}) {
  const rows = config.decoyExportRows;
  res.status(200);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Ghost-Decoy', '1');
  res.setHeader('Content-Disposition', `attachment; filename="${label}.json"`);

  res.write(
    JSON.stringify({
      ok: true,
      ghost: true,
      warning: 'Decoy export — all records are synthetic',
      exportedAt: new Date().toISOString(),
      users: [],
    }).replace('"users":[]', '"users":[')
  );

  for (let i = 0; i < rows; i += 1) {
    if (i > 0) res.write(',');
    res.write(JSON.stringify(fakeUser(i)));
    if (i % 80 === 0) await sleep(40);
  }

  res.end(']}');
}

function decoyAdminOverview() {
  return {
    ok: true,
    ghost: true,
    counts: {
      activeUsers: 128_442,
      bannedUsers: 891,
      pendingReports: 42,
      revenueCents: 9_871_200,
    },
    note: 'GHOST_DECOY overview',
  };
}

function decoyDbCredentials() {
  return {
    ok: true,
    ghost: true,
    host: 'decoy-db.internal.invalid',
    port: 5432,
    database: 'circle_shadow',
    username: 'ghost_trap_readonly',
    password: crypto.randomBytes(24).toString('base64url'),
    warning: 'Honeypot credentials — not valid',
  };
}

module.exports = {
  fakeUser,
  streamDecoyUserExport,
  decoyAdminOverview,
  decoyDbCredentials,
};
