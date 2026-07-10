/**
 * Early middleware — block known bad IPs and score probe paths.
 */

const { isEnabled, config } = require('../config');
const { clientKey } = require('../lib/clientKey');
const { isProbePath } = require('../lib/honeypots');
const { addThreat, getScore } = require('../lib/threatScore');
const { isBlocked, getBlockInfo, blockIp } = require('../lib/blocklist');
const { pushEvent } = require('../lib/events');
const { applyTarpit } = require('../lib/tarpit');

function maybeBlock(ip, score, meta = {}) {
  if (score < config.blockThreshold) return false;
  if (isBlocked(ip)) return true;
  blockIp(ip, config.blockDurationMs, 'ghost_shield_threshold');
  pushEvent({
    type: 'ip_blocked',
    ip,
    score,
    ...meta,
  });
  return true;
}

function recordThreat(ip, reason, points, meta = {}) {
  if (!isEnabled() || !ip) return 0;
  const score = addThreat(ip, points);
  pushEvent({
    type: 'threat',
    ip,
    reason,
    points,
    score,
    ...meta,
  });
  maybeBlock(ip, score, { reason });
  return score;
}

function sendBlocked(res, ip) {
  const info = getBlockInfo(ip);
  res.status(403).json({
    ok: false,
    error: 'ghost_shield_active',
    message: 'Access blocked by Ghost Security.',
    retryAfterMs: info?.retryAfterMs ?? config.blockDurationMs,
  });
}

function createProbeGuard() {
  return async (req, res, next) => {
    if (!isEnabled()) return next();

    const ip = clientKey(req);
    if (isBlocked(ip)) {
      await applyTarpit(ip);
      return sendBlocked(res, ip);
    }

    if (isProbePath(req.path)) {
      const score = recordThreat(ip, 'probe_path', config.points.probePath, {
        path: req.path,
        method: req.method,
      });
      await applyTarpit(ip);
      if (score >= config.blockThreshold || isBlocked(ip)) {
        return sendBlocked(res, ip);
      }
    }

    return next();
  };
}

module.exports = {
  createProbeGuard,
  recordThreat,
  sendBlocked,
  maybeBlock,
};
