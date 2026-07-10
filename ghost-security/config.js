/**
 * Ghost Security configuration (env-driven).
 */

function envFlag(name, defaultOn = true) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === '') return defaultOn;
  const v = String(raw).trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

function envInt(name, fallback) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === '') return fallback;
  const n = Number.parseInt(String(raw).trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const config = {
  enabled: envFlag('GHOST_SECURITY_ENABLED', true),

  /** Threat points before IP block. */
  blockThreshold: envInt('GHOST_SECURITY_BLOCK_THRESHOLD', 120),

  /** How long a block lasts (ms). */
  blockDurationMs: envInt('GHOST_SECURITY_BLOCK_DURATION_MS', 60 * 60 * 1000),

  /** Base tarpit delay per threat tier (ms). */
  tarpitBaseMs: envInt('GHOST_SECURITY_TARPIT_BASE_MS', 800),

  /** Max tarpit delay (ms). */
  tarpitMaxMs: envInt('GHOST_SECURITY_TARPIT_MAX_MS', 12_000),

  /** Max events kept in memory. */
  eventRingSize: envInt('GHOST_SECURITY_EVENT_RING', 500),

  /** Decoy export row count for honeypots. */
  decoyExportRows: envInt('GHOST_SECURITY_DECOY_ROWS', 2500),

  /** Points per event type. */
  points: {
    probePath: 35,
    honeypotHit: 80,
    adminUnauthorized: 25,
    adminForbidden: 20,
    rateLimited: 15,
  },
};

function isEnabled() {
  return config.enabled;
}

module.exports = { config, isEnabled };
