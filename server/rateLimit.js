/**
 * Simple sliding-window rate limiter (per key, in-memory).
 * Good enough for single-node dev/small deploy; swap for Redis in production.
 */

const buckets = new Map();

function hit(key, { windowMs, max } = { windowMs: 60_000, max: 30 }) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.resetAt) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count += 1;
  if (b.count > max) {
    return { ok: false, retryAfterMs: Math.max(0, b.resetAt - now) };
  }
  return { ok: true, retryAfterMs: 0 };
}

function peek(key, { windowMs, max } = { windowMs: 60_000, max: 30 }) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.resetAt) {
    return { used: 0, limit: max, resetAt: now + windowMs, remaining: max };
  }
  return {
    used: b.count,
    limit: max,
    resetAt: b.resetAt,
    remaining: Math.max(0, max - b.count),
  };
}

function clientKey(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) {
    return xf.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

module.exports = { hit, peek, clientKey };
