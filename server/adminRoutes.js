const crypto = require('crypto');
const express = require('express');
const adminService = require('./adminService');
const { logAdminAction } = require('./adminAuditService');
const { requireSuperAdmin } = require('./authMiddleware');
const { hit, clientKey } = require('./rateLimit');

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function createAdminRouter() {
  const router = express.Router();

  router.use((req, res, next) => {
    const lim = hit(`admin:${clientKey(req)}`, { windowMs: 10_000, max: 80 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    return next();
  });

  router.use((req, res, next) => {
    req.adminTraceId = req.header('x-trace-id') || crypto.randomUUID();
    res.setHeader('x-trace-id', req.adminTraceId);
    next();
  });

  router.get('/me', asyncRoute(async (req, res) => {
    const ctx = await adminService.getUserAuthContext(req.circleUserId);
    res.status(200).json({
      ok: true,
      admin: {
        userId: req.circleUserId,
        displayName: ctx?.displayName || 'Admin',
        email: ctx?.email || null,
        roles: ctx?.roles || [],
        allowlistAccess: adminService.canAccessByAllowlist(ctx?.email),
      },
    });
  }));

  router.get('/overview', asyncRoute(async (req, res) => {
    const counts = await adminService.getDashboardCounts();
    res.status(200).json({ ok: true, counts });
  }));

  router.get('/users', asyncRoute(async (req, res) => {
    const users = await adminService.listUsers({
      search: req.query.search,
      limit: Number(req.query.limit) || 50,
    });
    res.status(200).json({ ok: true, users });
  }));

  router.post('/users/:userId/force-logout', asyncRoute(async (req, res) => {
    await adminService.forceLogoutUser(req.params.userId);
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.force_logout',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/suspend', asyncRoute(async (req, res) => {
    await adminService.setAccountStatus(req.params.userId, 'suspended');
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.suspend',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/unsuspend', asyncRoute(async (req, res) => {
    await adminService.setAccountStatus(req.params.userId, 'active');
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.unsuspend',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/roles/grant', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.grantRole({
      actorUserId: req.circleUserId,
      userId: req.params.userId,
      role: req.body?.role,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'roles.grant',
      targetType: 'user_role',
      targetId: req.params.userId,
      metadata: { role: req.body?.role || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/roles/revoke', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.revokeRole({
      userId: req.params.userId,
      role: req.body?.role,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'roles.revoke',
      targetType: 'user_role',
      targetId: req.params.userId,
      metadata: { role: req.body?.role || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/content/config', asyncRoute(async (_req, res) => {
    const featureFlags = await adminService.getConfig('ops.featureFlags', {});
    const maintenance = await adminService.getConfig('ops.maintenance', {
      enabled: false,
      message: '',
    });
    res.status(200).json({
      ok: true,
      config: { featureFlags, maintenance },
    });
  }));

  router.put('/content/config', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    await adminService.setConfig({
      key: 'ops.featureFlags',
      value: body.featureFlags || {},
      actorUserId: req.circleUserId,
    });
    await adminService.setConfig({
      key: 'ops.maintenance',
      value: body.maintenance || { enabled: false, message: '' },
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_config',
      targetType: 'app_config',
      targetId: 'global',
      metadata: body,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/moderation/reports', asyncRoute(async (req, res) => {
    const items = await adminService.listModerationReports({
      status: req.query.status || '',
      limit: Number(req.query.limit) || 50,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/moderation/reports/:reportId/action', asyncRoute(async (req, res) => {
    const status = req.body?.status;
    await adminService.updateModerationReport(req.params.reportId, status);
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'moderation.resolve_report',
      targetType: 'moderation_report',
      targetId: req.params.reportId,
      metadata: { status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/analytics/funnel', asyncRoute(async (_req, res) => {
    const funnel = await adminService.getFunnelMetrics();
    res.status(200).json({ ok: true, funnel });
  }));

  router.get('/ops/flags', asyncRoute(async (_req, res) => {
    const flags = await adminService.getConfig('ops.featureFlags', {});
    res.status(200).json({ ok: true, flags });
  }));

  router.put('/ops/flags', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.setConfig({
      key: 'ops.featureFlags',
      value: req.body?.flags || {},
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'ops.flags_update',
      targetType: 'app_config',
      targetId: 'ops.featureFlags',
      metadata: req.body?.flags || {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/ops/maintenance', asyncRoute(async (_req, res) => {
    const maintenance = await adminService.getConfig('ops.maintenance', {
      enabled: false,
      message: '',
    });
    res.status(200).json({ ok: true, maintenance });
  }));

  router.put('/ops/maintenance', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const payload = {
      enabled: Boolean(req.body?.enabled),
      message: String(req.body?.message || '').slice(0, 240),
    };
    await adminService.setConfig({
      key: 'ops.maintenance',
      value: payload,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'ops.maintenance_update',
      targetType: 'app_config',
      targetId: 'ops.maintenance',
      metadata: payload,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, maintenance: payload });
  }));

  router.get('/finance/status', (_req, res) => {
    res.status(200).json({
      ok: true,
      status: 'stub',
      message: 'Finance provider integration is not configured yet.',
    });
  });

  router.post('/finance/actions', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const kind = String(req.body?.kind || '').slice(0, 48);
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'finance.stub_action',
      targetType: 'finance',
      targetId: kind || null,
      metadata: req.body || {},
      traceId: req.adminTraceId,
    });
    res.status(501).json({ ok: false, error: 'not_implemented', kind });
  }));

  router.get('/audit-logs', asyncRoute(async (req, res) => {
    const items = await adminService.listAuditLogs({ limit: Number(req.query.limit) || 100 });
    res.status(200).json({ ok: true, items });
  }));

  router.use((err, req, res, _next) => {
    const code = err?.code || 'server_error';
    const status =
      code === 'BAD_ROLE' || code === 'BAD_REQUEST'
        ? 400
        : code === 'superadmin_required'
        ? 403
        : 500;
    console.error(`[admin][${req.adminTraceId || 'no-trace'}]`, err);
    res.status(status).json({ ok: false, error: String(code).toLowerCase() });
  });

  return router;
}

module.exports = { createAdminRouter };
