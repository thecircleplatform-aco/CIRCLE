const authService = require('./authService');
const adminService = require('./adminService');

function requireAuth() {
  return (req, res, next) => {
    const auth = req.header('authorization') || '';
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    const legacy = req.header('x-circle-user-id')?.trim();
    if (bearer) {
      const sub = authService.verifyAccessToken(bearer);
      if (sub) {
        req.circleUserId = sub;
        setImmediate(() => {
          authService.touchProfileLastActiveThrottled(sub).catch((e) => console.warn('[presence]', e?.message || e));
        });
        return next();
      }
      // Continuity fallback for legacy clients carrying user id header.
      if (legacy && legacy.length >= 8) {
        req.circleUserId = legacy;
        setImmediate(() => {
          authService.touchProfileLastActiveThrottled(legacy).catch((e) => console.warn('[presence]', e?.message || e));
        });
        return next();
      }
      return res.status(401).json({ ok: false, error: 'invalid_token' });
    }
    if (legacy && legacy.length >= 8) {
      req.circleUserId = legacy;
      setImmediate(() => {
        authService.touchProfileLastActiveThrottled(legacy).catch((e) => console.warn('[presence]', e?.message || e));
      });
      return next();
    }
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  };
}

function requireAdmin() {
  return async (req, res, next) => {
    try {
      const userId = req.circleUserId;
      if (!userId) return res.status(401).json({ ok: false, error: 'unauthorized' });
      const ok = await adminService.isAdminUser(userId);
      if (!ok) return res.status(403).json({ ok: false, error: 'admin_required' });
      return next();
    } catch (e) {
      console.error('[requireAdmin]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  };
}

function requireSuperAdmin() {
  return async (req, res, next) => {
    try {
      const userId = req.circleUserId;
      if (!userId) return res.status(401).json({ ok: false, error: 'unauthorized' });
      const ok = await adminService.isSuperAdminUser(userId);
      if (!ok) return res.status(403).json({ ok: false, error: 'superadmin_required' });
      return next();
    } catch (e) {
      console.error('[requireSuperAdmin]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  };
}

module.exports = { requireAuth, requireAdmin, requireSuperAdmin };
