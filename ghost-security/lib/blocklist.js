/**
 * Temporary IP blocks after Ghost threshold is exceeded.
 */

const blocks = new Map();

function blockIp(ip, durationMs, reason = 'ghost_shield') {
  if (!ip) return;
  const until = Date.now() + Math.max(1000, durationMs);
  blocks.set(ip, { until, reason, blockedAt: Date.now() });
}

function isBlocked(ip) {
  if (!ip) return false;
  const b = blocks.get(ip);
  if (!b) return false;
  if (Date.now() > b.until) {
    blocks.delete(ip);
    return false;
  }
  return true;
}

function getBlockInfo(ip) {
  const b = blocks.get(ip);
  if (!b || Date.now() > b.until) return null;
  return {
    reason: b.reason,
    blockedAt: b.blockedAt,
    until: b.until,
    retryAfterMs: Math.max(0, b.until - Date.now()),
  };
}

function unblockIp(ip) {
  blocks.delete(ip);
}

function listBlocked(limit = 50) {
  const now = Date.now();
  const rows = [];
  for (const [ip, b] of blocks.entries()) {
    if (now > b.until) {
      blocks.delete(ip);
      continue;
    }
    rows.push({
      ip,
      reason: b.reason,
      blockedAt: b.blockedAt,
      until: b.until,
      retryAfterMs: b.until - now,
    });
  }
  rows.sort((a, b) => b.blockedAt - a.blockedAt);
  return rows.slice(0, limit);
}

module.exports = { blockIp, isBlocked, getBlockInfo, unblockIp, listBlocked };
