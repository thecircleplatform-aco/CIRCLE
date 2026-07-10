const crypto = require('crypto');
const express = require('express');
const adminService = require('../adminService');
const privateCircleService = require('../privateCircleService');
const creatorStudioService = require('../creatorStudioService');
const cmsAiService = require('../cmsAiService');
const licenseService = require('../licenseService');
const martService = require('../martService');
const circleCatalogService = require('../circleCatalogService');
const { logAdminAction } = require('../adminAuditService');
const { requireSuperAdmin } = require('../authMiddleware');
const { hit, clientKey } = require('../rateLimit');
const { createAdminGhostStatusHandler } = require('../../ghost-security');
const { resolveWebTeamMembers } = require('../circleCrewDefaults');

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
    const devMode = adminService.isAdminDevMode();
    const roles = ctx?.roles || [];
    const effectiveRoles =
      devMode && superOk ? [...new Set([...roles, 'admin', 'superadmin'])] : roles;
    res.status(200).json({
      ok: true,
      admin: {
        userId: req.circleUserId,
        displayName: ctx?.displayName || 'Admin',
        email: ctx?.email || null,
        roles: effectiveRoles,
        allowlistAccess: adminService.canAccessByAllowlist(ctx?.email) || devMode,
        isSuperAdmin: superOk,
        devMode,
      },
    });
  }));

  router.get('/overview', asyncRoute(async (req, res) => {
    const counts = await adminService.getDashboardCounts();
    res.status(200).json({ ok: true, counts });
  }));

  router.get('/cms', asyncRoute(async (_req, res) => {
    const data = await adminService.getCmsBundle();
    res.status(200).json({ ok: true, data });
  }));

  router.put('/cms', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.replaceCmsBundle(req.body || {});
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'cms.replace_bundle',
      targetType: 'cms',
      targetId: 'global',
      metadata: {},
      traceId: req.adminTraceId,
    });
    const data = await adminService.getCmsBundle();
    res.status(200).json({ ok: true, data });
  }));

  router.get('/licenses', asyncRoute(async (req, res) => {
    const out = await licenseService.listAllLicensesAdmin({
      limit: Number(req.query.limit) || 100,
      offset: Number(req.query.offset) || 0,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.get('/users', asyncRoute(async (req, res) => {
    const users = await adminService.listUsers({
      search: req.query.search,
      limit: Number(req.query.limit) || 50,
      segment: typeof req.query.segment === 'string' ? req.query.segment : 'all',
    });
    res.status(200).json({ ok: true, users });
  }));

  router.get('/users/insights', asyncRoute(async (_req, res) => {
    const insights = await adminService.getUsersInsights();
    res.status(200).json({ ok: true, insights });
  }));

  router.get('/support/queue', asyncRoute(async (req, res) => {
    const items = await adminService.listSupportQueueAdmin({
      limit: Number(req.query.limit) || 80,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/users/create-admin', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const out = await adminService.createAdminUser({
      actorUserId: req.circleUserId,
      displayName: body.displayName,
      email: body.email,
      password: body.password,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.create_admin',
      targetType: 'user',
      targetId: out.userId,
      metadata: { email: out.email, role: out.role },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, user: out });
  }));

  router.get('/circles', asyncRoute(async (req, res) => {
    const circles = await adminService.listCirclesAdmin({
      search: req.query.search,
      limit: Number(req.query.limit) || 120,
    });
    res.status(200).json({ ok: true, circles });
  }));

  router.get('/private-circle-upgrades', asyncRoute(async (req, res) => {
    const applications = await privateCircleService.listUpgradeApplicationsAdmin({
      status: typeof req.query.status === 'string' ? req.query.status : 'pending',
      limit: Number(req.query.limit) || 50,
    });
    res.status(200).json({ ok: true, applications });
  }));

  router.post('/private-circle-upgrades/:applicationId/review', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const approve = Boolean(req.body?.approve);
    const notes = typeof req.body?.notes === 'string' ? req.body.notes : '';
    const out = await privateCircleService.reviewUpgradeApplication(req.circleUserId, req.params.applicationId, {
      approve,
      notes,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: approve ? 'private_circle.upgrade_approve' : 'private_circle.upgrade_reject',
      targetType: 'private_circle_upgrade',
      targetId: req.params.applicationId,
      metadata: { approve },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.post('/circles', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const circle = await adminService.createCircleAdmin({
      id: body.id,
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.create',
      targetType: 'circle',
      targetId: circle?.id || null,
      metadata: { slug: circle?.slug || null, title: circle?.title || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, circle });
  }));

  router.put('/circles/:circleId', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const circle = await adminService.updateCircleAdmin(req.params.circleId, {
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.update',
      targetType: 'circle',
      targetId: circle?.id || req.params.circleId,
      metadata: {
        slug: body.slug !== undefined,
        title: body.title !== undefined,
        sortOrder: body.sortOrder !== undefined,
        iconUrl: body.iconUrl !== undefined,
        bannerUrl: body.bannerUrl !== undefined,
        rulesText: body.rulesText !== undefined,
      },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, circle });
  }));

  router.delete('/circles/:circleId', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const out = await adminService.deleteCircleAdmin(req.params.circleId);
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.delete',
      targetType: 'circle',
      targetId: req.params.circleId,
      metadata: out,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.get('/circles/:circleId/admins', asyncRoute(async (req, res) => {
    const admins = await adminService.listCircleAdminsAdmin(req.params.circleId);
    res.status(200).json({ ok: true, admins });
  }));

  router.get('/circles/:circleId/admin-candidates', asyncRoute(async (req, res) => {
    const users = await adminService.listCircleAdminCandidatesAdmin({
      circleId: req.params.circleId,
      search: req.query.search,
      limit: Number(req.query.limit) || 80,
    });
    res.status(200).json({ ok: true, users });
  }));

  router.post('/circles/:circleId/admins/:userId', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const admin = await adminService.bindCircleAdmin({
      actorUserId: req.circleUserId,
      circleId: req.params.circleId,
      userId: req.params.userId,
      badgeLabel: req.body?.badgeLabel || 'Circle Admin',
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.bind_admin',
      targetType: 'circle_admin',
      targetId: `${req.params.circleId}:${req.params.userId}`,
      metadata: { badgeLabel: req.body?.badgeLabel || 'Circle Admin' },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, admin });
  }));

  router.get('/circles/:circleId/registry', asyncRoute(async (req, res) => {
    const circleRegistryService = require('./circleRegistryService');
    const bundle = await circleRegistryService.getRegistryBundleAdmin(req.params.circleId);
    res.status(200).json({
      ok: true,
      circle: bundle.circle,
      registry: bundle.registry,
      certificate: circleRegistryService.mapCertificateRow(bundle.certificate),
      growth: bundle.growth,
    });
  }));

  router.put('/circles/:circleId/registry', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const circleRegistryService = require('./circleRegistryService');
    if (
      body.slug !== undefined ||
      body.title !== undefined ||
      body.sortOrder !== undefined ||
      body.iconUrl !== undefined ||
      body.bannerUrl !== undefined ||
      body.rulesText !== undefined
    ) {
      await adminService.updateCircleAdmin(req.params.circleId, {
        slug: body.slug,
        title: body.title,
        sortOrder: body.sortOrder,
        iconUrl: body.iconUrl,
        bannerUrl: body.bannerUrl,
        rulesText: body.rulesText,
      });
    }
    const bundle = await circleRegistryService.updateRegistryAdmin(req.params.circleId, {
      ownerUserId: body.ownerUserId,
      ageRestriction: body.ageRestriction,
      securityLevelOverride: body.securityLevelOverride,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.registry_update',
      targetType: 'circle',
      targetId: req.params.circleId,
      metadata: {
        ownerUserId: body.ownerUserId !== undefined,
        ageRestriction: body.ageRestriction !== undefined,
        securityLevelOverride: body.securityLevelOverride !== undefined,
      },
      traceId: req.adminTraceId,
    });
    res.status(200).json({
      ok: true,
      circle: bundle.circle,
      registry: bundle.registry,
      certificate: circleRegistryService.mapCertificateRow(bundle.certificate),
      growth: bundle.growth,
    });
  }));

  router.post('/circles/:circleId/certificate', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const circleRegistryService = require('./circleRegistryService');
    const approve = body.approve === true || body.status === 'approved';
    const certificate = await circleRegistryService.issueCertificate({
      circleId: req.params.circleId,
      status: approve ? 'approved' : 'pending',
      actorUserId: req.circleUserId,
      reviewNotes: body.reviewNotes,
      platformLiabilityPct: body.platformLiabilityPct,
      adminLiabilityPct: body.adminLiabilityPct,
      issuedBy: body.issuedBy,
      issuerMotherNetwork: body.issuerMotherNetwork,
      issuerPlatform: body.issuerPlatform,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: approve ? 'circles.certificate_approve' : 'circles.certificate_pending',
      targetType: 'circle_certificate',
      targetId: req.params.circleId,
      metadata: { status: certificate?.status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, certificate });
  }));

  router.put('/circles/:circleId/certificate', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const body = req.body || {};
    const circleRegistryService = require('./circleRegistryService');
    const certificate = await circleRegistryService.updateCertificateAdmin(req.params.circleId, {
      status: body.status,
      actorUserId: req.circleUserId,
      reviewNotes: body.reviewNotes,
      platformLiabilityPct: body.platformLiabilityPct,
      adminLiabilityPct: body.adminLiabilityPct,
      issuedBy: body.issuedBy,
      issuerMotherNetwork: body.issuerMotherNetwork,
      issuerPlatform: body.issuerPlatform,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.certificate_update',
      targetType: 'circle_certificate',
      targetId: req.params.circleId,
      metadata: { status: body.status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, certificate });
  }));

  router.post('/circles/:circleId/metrics/recompute', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const circleRegistryService = require('./circleRegistryService');
    const bundle = await circleRegistryService.getRegistryBundleAdmin(req.params.circleId);
    await circleRegistryService.captureMetricSnapshot(bundle.circle.id, { force: true });
    const growth = await circleRegistryService.computeGrowthMetrics(bundle.circle.id);
    res.status(200).json({ ok: true, growth });
  }));

  router.delete('/circles/:circleId/admins/:userId', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await adminService.unbindCircleAdmin({
      actorUserId: req.circleUserId,
      circleId: req.params.circleId,
      userId: req.params.userId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'circles.unbind_admin',
      targetType: 'circle_admin',
      targetId: `${req.params.circleId}:${req.params.userId}`,
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true });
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

  router.post('/users/:userId/flag', asyncRoute(async (req, res) => {
    const out = await adminService.flagUserAdmin({
      actorUserId: req.circleUserId,
      targetUserId: req.params.userId,
      reason: req.body?.reason,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.flag',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: { flagId: out.flagId },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.delete('/users/:userId/flag', asyncRoute(async (req, res) => {
    const out = await adminService.clearUserFlagsAdmin({
      actorUserId: req.circleUserId,
      targetUserId: req.params.userId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'users.flag_clear',
      targetType: 'user',
      targetId: req.params.userId,
      metadata: { cleared: out.cleared },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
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

  router.get('/content/blog-posts', asyncRoute(async (req, res) => {
    const items = await adminService.listCmsBlogPostsAdmin({
      search: req.query.search,
      status: typeof req.query.status === 'string' ? req.query.status : '',
      limit: Number(req.query.limit) || 120,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/content/blog-posts', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const post = await adminService.createCmsBlogPostAdmin(req.body || {});
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.blog_post_create',
      targetType: 'cms_blog_post',
      targetId: post?.slug || null,
      metadata: { title: post?.title || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, post });
  }));

  router.put('/content/blog-posts/:slug', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const post = await adminService.updateCmsBlogPostAdmin(req.params.slug, req.body || {});
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.blog_post_update',
      targetType: 'cms_blog_post',
      targetId: post?.slug || req.params.slug,
      metadata: { title: post?.title || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, post });
  }));

  router.delete('/content/blog-posts/:slug', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const out = await adminService.deleteCmsBlogPostAdmin(req.params.slug);
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.blog_post_delete',
      targetType: 'cms_blog_post',
      targetId: req.params.slug,
      metadata: out,
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, ...out });
  }));

  router.post('/content/blog-html-ai', requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const html = await cmsAiService.generateBlogPostHtmlFromDraft(req.body || {});
      await logAdminAction({
        actorUserId: req.circleUserId,
        action: 'content.blog_html_ai',
        targetType: 'cms_ai',
        targetId: 'blog_html',
        metadata: { draftChars: String(req.body?.sourceText || '').length },
        traceId: req.adminTraceId,
      });
      return res.status(200).json({ ok: true, html });
    } catch (e) {
      const code = e?.code;
      if (code === 'CMS_AI_DISABLED') {
        return res.status(503).json({
          ok: false,
          error: 'cms_ai_disabled',
          reason: 'Set DEEPSEEK_API_KEY on the server (same key as translation).',
        });
      }
      if (code === 'BAD_REQUEST') {
        return res.status(400).json({ ok: false, error: 'bad_request', reason: 'sourceText is required.' });
      }
      if (code === 'CMS_AI_BAD_KEY') {
        return res.status(503).json({ ok: false, error: 'cms_ai_bad_key', reason: String(e.message || '') });
      }
      console.error('[admin blog-html-ai]', e);
      return res.status(500).json({ ok: false, error: 'server_error', reason: String(e?.message || e) });
    }
  }));

  router.get('/content/download-links', asyncRoute(async (_req, res) => {
    const links = await adminService.getConfig('web.downloadLinks', []);
    res.status(200).json({ ok: true, links: Array.isArray(links) ? links : [] });
  }));

  router.put('/content/download-links', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const input = Array.isArray(req.body?.links) ? req.body.links : [];
    const links = input
      .map((item) => ({
        id: String(item?.id || '').trim().slice(0, 64),
        name: String(item?.name || '').trim().slice(0, 120),
        detail: String(item?.detail || '').trim().slice(0, 400),
        actions: Array.isArray(item?.actions)
          ? item.actions
              .map((a) => ({
                label: String(a?.label || '').trim().slice(0, 120),
                href: String(a?.href || '').trim().slice(0, 2048),
                variant: String(a?.variant || '').trim().slice(0, 32),
              }))
              .filter((a) => a.label && a.href)
          : [],
      }))
      .filter((item) => item.id && item.name);
    await adminService.setConfig({
      key: 'web.downloadLinks',
      value: links,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_download_links',
      targetType: 'app_config',
      targetId: 'web.downloadLinks',
      metadata: { count: links.length },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, links });
  }));

  router.get('/content/pricing-plans', asyncRoute(async (_req, res) => {
    const plans = await adminService.getConfig('web.pricingPlans', []);
    res.status(200).json({ ok: true, plans: Array.isArray(plans) ? plans : [] });
  }));

  router.put('/content/pricing-plans', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const input = Array.isArray(req.body?.plans) ? req.body.plans : [];
    const plans = input
      .map((item) => ({
        id: String(item?.id || '').trim().slice(0, 64),
        name: String(item?.name || '').trim().slice(0, 120),
        priceText: String(item?.priceText || '').trim().slice(0, 64),
        periodText: String(item?.periodText || '').trim().slice(0, 64),
        description: String(item?.description || '').trim().slice(0, 400),
        ctaLabel: String(item?.ctaLabel || '').trim().slice(0, 120),
        ctaUrl: String(item?.ctaUrl || '').trim().slice(0, 2048),
        comingSoon: Boolean(item?.comingSoon),
        comingSoonBadge: String(item?.comingSoonBadge || '').trim().slice(0, 48),
      }))
      .filter((item) => item.id && item.name);
    await adminService.setConfig({
      key: 'web.pricingPlans',
      value: plans,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_pricing_plans',
      targetType: 'app_config',
      targetId: 'web.pricingPlans',
      metadata: { count: plans.length },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, plans });
  }));

  router.get('/content/faq-items', asyncRoute(async (_req, res) => {
    const items = await adminService.getConfig('web.faqItems', []);
    res.status(200).json({ ok: true, items: Array.isArray(items) ? items : [] });
  }));

  router.put('/content/faq-items', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const input = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = input
      .map((row) => ({
        id: String(row?.id || '').trim().slice(0, 64),
        question: String(row?.question || '').trim().slice(0, 400),
        answer: String(row?.answer || '').trim().slice(0, 4000),
      }))
      .filter((row) => row.question && row.answer);
    await adminService.setConfig({
      key: 'web.faqItems',
      value: items,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_faq_items',
      targetType: 'app_config',
      targetId: 'web.faqItems',
      metadata: { count: items.length },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.get('/content/team-members', asyncRoute(async (_req, res) => {
    const membersRaw = await adminService.getConfig('web.teamMembers', []);
    const members = resolveWebTeamMembers(membersRaw);
    res.status(200).json({ ok: true, members });
  }));

  router.put('/content/team-members', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const input = Array.isArray(req.body?.members) ? req.body.members : [];
    const members = input
      .map((row) => ({
        id: String(row?.id || '').trim().slice(0, 64),
        name: String(row?.name || '').trim().slice(0, 120),
        role: String(row?.role || '').trim().slice(0, 120),
        bio: String(row?.bio || '').trim().slice(0, 2000),
        focus: String(row?.focus || '').trim().slice(0, 200),
        badge: String(row?.badge || '')
          .trim()
          .toLowerCase()
          .replace(/_/g, '-')
          .slice(0, 32),
        imageSeed: String(row?.imageSeed || '').trim().slice(0, 120),
        imageUrl: String(row?.imageUrl || '').trim().slice(0, 2048),
      }))
      .map((row) => {
        const out = { ...row };
        if (!out.badge) delete out.badge;
        return out;
      })
      .filter((row) => row.id && row.name);
    await adminService.setConfig({
      key: 'web.teamMembers',
      value: members,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_team_members',
      targetType: 'app_config',
      targetId: 'web.teamMembers',
      metadata: { count: members.length },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, members });
  }));

  router.get('/content/agent-prompts', asyncRoute(async (_req, res) => {
    const eddieSystemPrompt = await adminService.getConfig('agent.eddieSystemPrompt', '');
    const ghostSystemPrompt = await adminService.getConfig('agent.ghostSystemPrompt', '');
    res.status(200).json({
      ok: true,
      eddieSystemPrompt: typeof eddieSystemPrompt === 'string' ? eddieSystemPrompt : '',
      ghostSystemPrompt: typeof ghostSystemPrompt === 'string' ? ghostSystemPrompt : '',
    });
  }));

  router.put('/content/agent-prompts', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const eddieSystemPrompt = String(req.body?.eddieSystemPrompt ?? '').slice(0, 12000);
    const ghostSystemPrompt = String(req.body?.ghostSystemPrompt ?? '').slice(0, 12000);
    await adminService.setConfig({
      key: 'agent.eddieSystemPrompt',
      value: eddieSystemPrompt,
      actorUserId: req.circleUserId,
    });
    await adminService.setConfig({
      key: 'agent.ghostSystemPrompt',
      value: ghostSystemPrompt,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_agent_prompts',
      targetType: 'app_config',
      targetId: 'agent.prompts',
      metadata: {},
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, eddieSystemPrompt, ghostSystemPrompt });
  }));

  router.get('/content/ai-support-knowledge', asyncRoute(async (_req, res) => {
    const raw = await adminService.getConfig('ai.supportKnowledgeMd', '');
    const markdown =
      typeof raw === 'string'
        ? raw
        : raw && typeof raw === 'object' && typeof raw.markdown === 'string'
          ? raw.markdown
          : '';
    res.status(200).json({ ok: true, markdown: String(markdown || '') });
  }));

  router.put('/content/ai-support-knowledge', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const markdown = String(req.body?.markdown ?? '').slice(0, 80_000);
    await adminService.setConfig({
      key: 'ai.supportKnowledgeMd',
      value: markdown,
      actorUserId: req.circleUserId,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'content.update_ai_support_knowledge',
      targetType: 'app_config',
      targetId: 'ai.supportKnowledgeMd',
      metadata: { length: markdown.length },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, markdown });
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

  router.get('/analytics/live-status', asyncRoute(async (req, res) => {
    const analytics = await adminService.getLiveStatusAnalytics({ range: req.query.range || '7d' });
    res.status(200).json({ ok: true, analytics });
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

  router.get('/users/:userId/storage-usage', asyncRoute(async (req, res) => {
    const stats = await adminService.getUserStorageUsageStats(req.params.userId);
    res.status(200).json({ ok: true, stats });
  }));

  router.get('/creator-studio/applications', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const items = await creatorStudioService.listApplications({
      status: typeof req.query.status === 'string' ? req.query.status : '',
      limit: Number(req.query.limit) || 120,
    });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/creator-studio/applications/:id/approve', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const application = await creatorStudioService.reviewApplication({
      applicationId: req.params.id,
      actorUserId: req.circleUserId,
      status: 'approved',
      reviewNote: req.body?.reviewNote,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'creator_studio.approve',
      targetType: 'creator_studio_application',
      targetId: req.params.id,
      metadata: { userId: application?.userId || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, application });
  }));

  router.post('/creator-studio/applications/:id/reject', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const application = await creatorStudioService.reviewApplication({
      applicationId: req.params.id,
      actorUserId: req.circleUserId,
      status: 'rejected',
      reviewNote: req.body?.reviewNote,
    });
    await logAdminAction({
      actorUserId: req.circleUserId,
      action: 'creator_studio.reject',
      targetType: 'creator_studio_application',
      targetId: req.params.id,
      metadata: { userId: application?.userId || null },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, application });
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

  router.get('/ghost-security/status', requireSuperAdmin(), createAdminGhostStatusHandler());

  router.get('/mart/listings', asyncRoute(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const listings = await martService.adminListListings({
      status,
      limit: Number(req.query.limit) || 100,
    });
    res.status(200).json({ ok: true, listings });
  }));

  router.post('/mart/listings/:listingId/moderate', asyncRoute(async (req, res) => {
    const action = typeof req.body?.action === 'string' ? req.body.action.trim() : '';
    const listing = await martService.adminModerateListing(req.params.listingId, action, req.circleUserId);
    await logAdminAction({
      adminUserId: req.circleUserId,
      action: `mart.listing.${action}`,
      targetType: 'mart_listing',
      targetId: req.params.listingId,
      metadata: { action },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, listing });
  }));

  router.get('/circle-catalog', asyncRoute(async (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const items = await circleCatalogService.adminListCatalog({ status });
    res.status(200).json({ ok: true, items });
  }));

  router.post('/circle-catalog', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const item = await circleCatalogService.adminUpsertCatalogItem(req.circleUserId, req.body || {});
    await logAdminAction({
      adminUserId: req.circleUserId,
      action: 'circle_catalog.upsert',
      targetType: 'circle_catalog_item',
      targetId: item.id,
      metadata: { kind: item.kind, status: item.status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, item });
  }));

  router.put('/circle-catalog/:itemId', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const item = await circleCatalogService.adminUpsertCatalogItem(req.circleUserId, {
      ...(req.body || {}),
      id: req.params.itemId,
    });
    await logAdminAction({
      adminUserId: req.circleUserId,
      action: 'circle_catalog.update',
      targetType: 'circle_catalog_item',
      targetId: item.id,
      metadata: { kind: item.kind, status: item.status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, item });
  }));

  router.post('/circle-catalog/:itemId/status', requireSuperAdmin(), asyncRoute(async (req, res) => {
    const status = typeof req.body?.status === 'string' ? req.body.status.trim() : 'draft';
    const item = await circleCatalogService.adminSetCatalogStatus(req.params.itemId, status);
    await logAdminAction({
      adminUserId: req.circleUserId,
      action: `circle_catalog.${status}`,
      targetType: 'circle_catalog_item',
      targetId: req.params.itemId,
      metadata: { status },
      traceId: req.adminTraceId,
    });
    res.status(200).json({ ok: true, item });
  }));

  router.post('/circle-catalog/seed-defaults', requireSuperAdmin(), asyncRoute(async (req, res) => {
    await circleCatalogService.ensureCircleCatalogSchema();
    await circleCatalogService.ensureSaveMessagesCatalogPublished();
    const items = await circleCatalogService.adminListCatalog({ status: 'published' });
    await logAdminAction({
      adminUserId: req.circleUserId,
      action: 'circle_catalog.seed_defaults',
      targetType: 'circle_catalog',
      targetId: 'defaults',
      metadata: { count: items.length },
      traceId: req.adminTraceId,
    });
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
