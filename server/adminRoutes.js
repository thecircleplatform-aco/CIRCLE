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
    const superOk = await adminService.isSuperAdminUser(req.circleUserId);
    res.status(200).json({
      ok: true,
      admin: {
        userId: req.circleUserId,
        displayName: ctx?.displayName || 'Admin',
        email: ctx?.email || null,
        roles: ctx?.roles || [],
        allowlistAccess: adminService.canAccessByAllowlist(ctx?.email),
        isSuperAdmin: superOk,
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

  router.get('/media', asyncRoute(async (req, res) => {
    const items = await adminService.listMediaArtifacts({
      limit: Number(req.query.limit) || 100,
    });
    res.status(200).json({ ok: true, items });
  }));

  /** Metadata-only media index (no URLs). */
  router.get('/media/metadata', asyncRoute(async (req, res) => {
    const items = await adminService.listMediaMetadata({
      limit: Number(req.query.limit) || 100,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/media/delete', asyncRoute(async (req, res) => {
    const fileId = String(req.body?.fileId || '').trim();
    if (!fileId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const result = await adminService.deleteMediaArtifact({ fileId });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'media.delete',
      targetType: 'media',
      targetId: fileId,
      metadata: result,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...result });
  }));

  router.get('/system/health', asyncRoute(async (_req, res) => {
    const summary = await adminService.getSystemHealthSummary();
    res.status(200).json({ ok: true, summary });
  }));

  router.post('/users/:userId/force-logout', asyncRoute(async (req, res) => {
    await adminService.forceLogoutUser(req.circleUserId, req.params.userId);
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
    await adminService.setAccountStatus(req.circleUserId, req.params.userId, 'suspended');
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
    await adminService.setAccountStatus(req.circleUserId, req.params.userId, 'active');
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

  router.put('/users/:userId', asyncRoute(async (req, res) => {
    const body = req.body || {};
    const result = await adminService.updateUserProfile({
      actorUserId: req.circleUserId,
      targetUserId: req.params.userId,
      email: body.email !== undefined ? body.email : undefined,
      displayName: body.displayName !== undefined ? body.displayName : undefined,
      mobileFingerprint: body.mobileFingerprint !== undefined ? body.mobileFingerprint : undefined,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.profile_update',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: {
        email: body.email !== undefined,
        displayName: body.displayName !== undefined,
        mobileFingerprint: body.mobileFingerprint !== undefined,
        changed: result.changed,
      },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...result });
  }));

  router.delete('/users/:userId', asyncRoute(async (req, res) => {
    await adminService.deleteUserAccount({
      actorUserId: req.circleUserId,
      targetUserId: req.params.userId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.delete',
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

  router.get('/drops/moderation/queue', asyncRoute(async (req, res) => {
    const items = await adminService.listDropsModerationQueue({ limit: Number(req.query.limit) || 80 });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/drops/:postId/moderation', asyncRoute(async (req, res) => {
    const body = req.body || {};
    await adminService.adminUpdateDrop({
      postId: req.params.postId,
      moderationState: body.moderationState,
      reachState: body.reachState,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'drops.moderation_update',
      targetType: 'post',
      targetId: req.params.postId,
      metadata: body,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/drops/trending', asyncRoute(async (req, res) => {
    const items = await adminService.listTrendingDropsAdmin({ limit: Number(req.query.limit) || 40 });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/drops/trending/override', asyncRoute(async (req, res) => {
    const postId = String(req.body?.postId || '').trim();
    const action = String(req.body?.action || '').trim();
    if (!postId) return res.status(400).json({ ok: false, error: 'bad_request' });
    await adminService.setTrendingOverride({ postId, action, actorUserId: req.circleUserId });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'drops.trending_override',
      targetType: 'post',
      targetId: postId,
      metadata: { action },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.delete('/drops/trending/override/:postId', asyncRoute(async (req, res) => {
    await adminService.clearTrendingOverride({ postId: req.params.postId });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'drops.trending_override_clear',
      targetType: 'post',
      targetId: req.params.postId,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/warn', asyncRoute(async (req, res) => {
    const message = String(req.body?.message || '').trim();
    if (!message) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await adminService.addUserWarning({
      actorUserId: req.circleUserId,
      userId: req.params.userId,
      message,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.warn',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.post('/users/:userId/posting-mute', asyncRoute(async (req, res) => {
    const until = Number(req.body?.mutedUntilMs || 0);
    await adminService.setUserPostingMute({ userId: req.params.userId, mutedUntilMs: until });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.posting_mute',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: { until },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.post('/users/:userId/creator-verify', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.setCreatorVerifiedFlag({
      userId: req.params.userId,
      verified: Boolean(req.body?.verified),
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.creator_verify',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: { verified: Boolean(req.body?.verified) },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/users/:userId/drops-stats', asyncRoute(async (req, res) => {
    const stats = await adminService.getUserDropsStats(req.params.userId);
    res.status(200).json({ ok: true, stats });
  }));

  router.get('/drops/analytics', asyncRoute(async (_req, res) => {
    const engagement = await adminService.getDropsEngagementAnalytics();
    const topCreators = await adminService.listTopDropCreators({ limit: 15 });
    res.status(200).json({ ok: true, engagement, topCreators });
  }));

  router.get('/drops/ai-review', asyncRoute(async (req, res) => {
    const items = await adminService.listDropsAiReviewQueue({ limit: Number(req.query.limit) || 50 });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/drops/ai-review/:id/resolve', asyncRoute(async (req, res) => {
    await adminService.resolveDropsAiReviewItem({
      id: req.params.id,
      status: req.body?.status,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'drops.ai_review_resolve',
      targetType: 'drops_ai_review',
      targetId: req.params.id,
      metadata: { status: req.body?.status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/drops/content-limits', asyncRoute(async (_req, res) => {
    const limits = await adminService.getConfig('drops.limits', {});
    res.status(200).json({ ok: true, limits });
  }));

  router.put('/drops/content-limits', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.setConfig({
      key: 'drops.limits',
      value: req.body?.limits || {},
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'drops.limits_update',
      targetType: 'app_config',
      targetId: 'drops.limits',
      metadata: req.body?.limits || {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
  }));

  router.get('/audit-logs', asyncRoute(async (req, res) => {
    const items = await adminService.listAuditLogs({ limit: Number(req.query.limit) || 100 });
    res.status(200).json({ ok: true, items });
  }));

  router.use((err, req, res, _next) => {
    const code = err?.code || 'server_error';
    const status =
      code === 'BAD_ROLE' || code === 'BAD_REQUEST' || code === 'DUPLICATE_EMAIL' || code === 'CANNOT_DELETE_SELF'
        ? 400
        : code === 'NOT_FOUND'
        ? 404
        : code === 'superadmin_required' || code === 'SUPERADMIN_PROTECTED'
        ? 403
        : 500;
    console.error(`[admin][${req.adminTraceId || 'no-trace'}]`, err);
    res.status(status).json({ ok: false, error: String(code).toLowerCase() });
  });

  return router;
}

module.exports = { createAdminRouter };
