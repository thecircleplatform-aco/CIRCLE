const crypto = require('crypto');
const { q } = require('./db');
const { getServerEnv } = require('./envConfig');

function telemetryPepper() {
  const e = getServerEnv();
  return String(e.jwtSecret || e.databaseUrl || 'circle-telemetry').slice(0, 64);
}

function hashFingerprint(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  return crypto.createHash('sha256').update(s + '\n' + telemetryPepper(), 'utf8').digest('hex');
}

function normalizePlatform(p) {
  const x = String(p || '').trim().toLowerCase();
  if (x === 'ios' || x === 'android' || x === 'web') return x;
  return 'unknown';
}

function normalizeDeviceClass(d) {
  const x = String(d || '').trim().toLowerCase();
  if (x === 'mobile' || x === 'tablet' || x === 'desktop' || x === 'laptop') return x === 'laptop' ? 'desktop' : x;
  return 'unknown';
}

/**
 * @param {object} opts
 * @param {string} opts.userId
 * @param {string} [opts.clientPlatform]
 * @param {string} [opts.deviceClass]
 * @param {string} [opts.localeOrLang]
 * @param {string} [opts.countryHint]
 * @param {string} [opts.fingerprintRaw]
 * @param {string} [opts.appVersion]
 * @param {object} [opts.meta]
 */
async function recordDeviceObservation(opts) {
  const userId = String(opts.userId || '').trim();
  if (!userId) return;
  const id = crypto.randomUUID();
  const t = Date.now();
  const fpHash = opts.fingerprintRaw != null ? hashFingerprint(opts.fingerprintRaw) : null;
  const metaJson = JSON.stringify(opts.meta && typeof opts.meta === 'object' ? opts.meta : {});
  await q(
    `INSERT INTO user_device_observations (
      id, user_id, observed_at, client_platform, device_class, locale_or_lang, country_hint, fingerprint_hash, app_version, meta_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      t,
      normalizePlatform(opts.clientPlatform),
      normalizeDeviceClass(opts.deviceClass),
      opts.localeOrLang ? String(opts.localeOrLang).trim().slice(0, 64) : null,
      opts.countryHint ? String(opts.countryHint).trim().slice(0, 96) : null,
      fpHash,
      opts.appVersion ? String(opts.appVersion).trim().slice(0, 64) : null,
      metaJson,
    ]
  );
}

module.exports = {
  hashFingerprint,
  recordDeviceObservation,
  normalizePlatform,
  normalizeDeviceClass,
};
