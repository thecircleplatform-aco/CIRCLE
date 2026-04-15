const crypto = require('crypto');

const TTL_MS = 15 * 60 * 1000;
/** @type {Map<string, { key: string; contentType: string; expiresAt: number }>} */
const map = new Map();

function sweep() {
  const now = Date.now();
  for (const [k, v] of map) {
    if (v.expiresAt < now) {
      map.delete(k);
    }
  }
}

/**
 * One-time upload slot for browser → Circle → R2 (avoids R2 S3 endpoint CORS).
 */
function issue({ key, contentType }) {
  sweep();
  const token = crypto.randomUUID();
  map.set(token, {
    key,
    contentType,
    expiresAt: Date.now() + TTL_MS,
  });
  return token;
}

/**
 * @returns {{ key: string; contentType: string } | null}
 */
function take(token) {
  sweep();
  if (typeof token !== 'string' || token.length < 32) {
    return null;
  }
  const v = map.get(token);
  if (!v) {
    return null;
  }
  map.delete(token);
  if (v.expiresAt < Date.now()) {
    return null;
  }
  return { key: v.key, contentType: v.contentType };
}

module.exports = { issue, take };
