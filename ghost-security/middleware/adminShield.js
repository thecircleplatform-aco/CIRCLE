/**
 * Perimeter around authenticated admin API — scores failed access attempts.
 */

const { isEnabled, config } = require('../config');
const { clientKey } = require('../lib/clientKey');
const { isBlocked } = require('../lib/blocklist');
const { recordThreat, sendBlocked } = require('./probeGuard');
const { applyTarpit } = require('../lib/tarpit');
const { pushEvent } = require('../lib/events');

function createAdminShield() {
  return async (req, res, next) => {
    if (!isEnabled()) return next();

    const ip = clientKey(req);
    if (isBlocked(ip)) {
      await applyTarpit(ip);
      return sendBlocked(res, ip);
    }

    res.on('finish', () => {
      if (!isEnabled()) return;
      const status = res.statusCode;
      if (status === 401) {
        recordThreat(ip, 'admin_unauthorized', config.points.adminUnauthorized, {
          path: req.path,
          method: req.method,
        });
      } else if (status === 403) {
        recordThreat(ip, 'admin_forbidden', config.points.adminForbidden, {
          path: req.path,
          method: req.method,
        });
      } else if (status === 429) {
        recordThreat(ip, 'rate_limited', config.points.rateLimited, {
          path: req.path,
        });
      }
    });

    const score = req.ghostThreatScore;
    if (score != null && score > 40) {
      await applyTarpit(ip);
    }

    return next();
  };
}

function createAdminGhostStatusHandler() {
  const { getSecuritySnapshot } = require('../lib/snapshot');
  return (_req, res) => {
    res.status(200).json({ ok: true, ghost: getSecuritySnapshot() });
  };
}

function logHoneypotHit(req, trapName) {
  const ip = clientKey(req);
  pushEvent({
    type: 'honeypot',
    ip,
    trap: trapName,
    path: req.path,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
  });
  recordThreat(ip, 'honeypot_hit', config.points.honeypotHit, { trap: trapName, path: req.path });
}

module.exports = {
  createAdminShield,
  createAdminGhostStatusHandler,
  logHoneypotHit,
};
