const crypto = require('crypto');
const { getServerEnv } = require('./envConfig');

const TTL_MS = 15 * 60 * 1000;

/** Prefer a dedicated secret so upload tokens are stable even if JWT rotates. */
function signingSecret() {
  const e = getServerEnv();
  const fromEnv = String(process.env.R2_UPLOAD_TOKEN_SECRET || '').trim();
  const s = fromEnv || e.jwtSecret || e.jwtRefreshSecret || e.r2.secretAccessKey;
  return typeof s === 'string' && s.length >= 16 ? s : null;
}

function buildPayload(key, contentType, exp) {
  return JSON.stringify({ k: key, c: contentType, e: exp });
}

/**
 * Stateless signed upload slot (any app instance can verify).
 * Replaces the old in-memory Map, which broke on multi-machine deploys (presign on machine A,
 * POST to machine B → invalid_or_expired_token) and after cold starts.
 */
function issue({ key, contentType }) {
  const secret = signingSecret();
  if (!secret) {
    throw new Error('No secret for R2 proxy upload (set JWT_SECRET, R2_UPLOAD_TOKEN_SECRET, or R2_SECRET_ACCESS_KEY)');
  }
  const exp = Date.now() + TTL_MS;
  const payload = buildPayload(key, contentType, exp);
  const sigHex = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  const body64 = Buffer.from(payload, 'utf8').toString('base64url');
  return `v1.${body64}.${sigHex}`;
}

/**
 * @returns {{ key: string; contentType: string } | null}
 */
function take(token) {
  const secret = signingSecret();
  if (!secret || typeof token !== 'string' || token.length < 16) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    return null;
  }
  const [, body64, sigHex] = parts;
  if (!body64 || !sigHex || sigHex.length < 32) {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(body64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (
    !parsed ||
    typeof parsed.k !== 'string' ||
    typeof parsed.c !== 'string' ||
    typeof parsed.e !== 'number'
  ) {
    return null;
  }
  if (parsed.e < Date.now()) {
    return null;
  }
  const canonical = buildPayload(parsed.k, parsed.c, parsed.e);
  const expectedHex = crypto.createHmac('sha256', secret).update(canonical).digest('hex');
  if (expectedHex.length !== sigHex.length) {
    return null;
  }
  try {
    if (!crypto.timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(sigHex, 'hex'))) {
      return null;
    }
  } catch {
    return null;
  }
  return { key: parsed.k, contentType: parsed.c };
}

module.exports = { issue, take };
