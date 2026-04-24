/**
 * One-off / ops: seed user_device_observations from users.country + push_device_tokens.platform.
 * Run: node server/scripts/backfill-device-observations.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, many } = require('../db');
const { recordDeviceObservation } = require('../userTelemetryService');

async function main() {
  await initDb();
  const users = await many(
    `SELECT u.id AS user_id, u.country, u.mobile_fingerprint, u.created_at,
            (SELECT p.platform FROM push_device_tokens p WHERE p.user_id = u.id ORDER BY p.updated_at DESC NULLS LAST LIMIT 1) AS platform
     FROM users u`
  );
  let n = 0;
  const t = Date.now();
  for (const row of users) {
    const userId = String(row.user_id || '').trim();
    if (!userId) continue;
    const plat = String(row.platform || '').trim().toLowerCase();
    let clientPlatform = 'unknown';
    let deviceClass = 'unknown';
    if (plat === 'ios' || plat === 'android') {
      clientPlatform = plat;
      deviceClass = 'mobile';
    } else if (plat === 'web') {
      clientPlatform = 'web';
      deviceClass = 'desktop';
    }
    const country = row.country != null ? String(row.country).trim().slice(0, 96) : null;
    await recordDeviceObservation({
      userId,
      clientPlatform,
      deviceClass,
      localeOrLang: null,
      countryHint: country || undefined,
      fingerprintRaw: row.mobile_fingerprint ? String(row.mobile_fingerprint) : undefined,
      appVersion: 'backfill',
      meta: { source: 'backfill-device-observations', at: t },
    });
    n += 1;
    if (n % 200 === 0) process.stdout.write(`.\n`);
  }
  // eslint-disable-next-line no-console
  console.log(`Backfill wrote ${n} observation rows.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
