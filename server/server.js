const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { assertServerEnv, getServerEnv } = require('./envConfig');
assertServerEnv();

const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { initDb, one, q } = require('./db');
const circleSpaceService = require('./circleSpaceService');
const messageService = require('./messageService');
const { requireAuth, requireAdmin } = require('./authMiddleware');
const authService = require('./authService');
const { createAuthRouter } = require('./authRoutes');
const { createAdminRouter } = require('./adminRoutes');
const translateService = require('./translateService');
const eddieService = require('./eddieService');
const proxyTokens = require('./r2ProxyTokens');
const r2 = require('./r2Presign');
r2.warnPublicBaseIfMisconfigured();
const feedService = require('./feedService');
const dropsService = require('./dropsService');
const notificationService = require('./notificationService');
const pushService = require('./pushService');
const moderationService = require('./moderationService');
const dmPrefsService = require('./dmPrefsService');
const analyticsService = require('./analyticsService');
const { setupVoiceSignaling, emitVoiceHostModeration } = require('./voiceSignalingService');
const dmP2pCallService = require('./dmP2pCallService');
const userCallPrefsService = require('./userCallPrefsService');
const aiCompanionGeminiService = require('./aiCompanionGeminiService');
const aiSupportAssistantService = require('./aiSupportAssistantService');
const { hit, clientKey } = require('./rateLimit');
const adminService = require('./adminService');
const licenseService = require('./licenseService');
const userGroupService = require('./userGroupService');
const creatorStudioService = require('./creatorStudioService');
const { buildPublicStatusPageHtml } = require('./publicStatusPage');

const PORT = getServerEnv().port;
const ALLOWED_ORIGINS = getServerEnv().corsOriginsList;

/** Set after Socket.IO server is constructed; used by HTTP routes (e.g. DM voice ring). */
let circleSocketIo = null;

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}

async function getUserCircleCounts(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return { followersCount: 0, followingCount: 0 };
  const [followersRow, followingRow] = await Promise.all([
    one(`SELECT COUNT(*)::bigint AS c FROM follows WHERE target_user_id = ?`, [uid]),
    one(`SELECT COUNT(*)::bigint AS c FROM follows WHERE follower_user_id = ?`, [uid]),
  ]);
  return {
    followersCount: Number(followersRow?.c || 0),
    followingCount: Number(followingRow?.c || 0),
  };
}

async function emitProfileCircleStatsUpdate(actorUserId, targetUserId, circled) {
  if (!circleSocketIo) return;
  const actorId = String(actorUserId || '').trim();
  const targetId = String(targetUserId || '').trim();
  if (!actorId || !targetId) return;
  const [actorStats, targetStats] = await Promise.all([
    getUserCircleCounts(actorId),
    getUserCircleCounts(targetId),
  ]);
  const payload = {
    actorUserId: actorId,
    targetUserId: targetId,
    circled: Boolean(circled),
    actorStats,
    targetStats,
  };
  circleSocketIo.to(`user:${actorId}`).emit('profile_circles_updated', payload);
  if (targetId !== actorId) {
    circleSocketIo.to(`user:${targetId}`).emit('profile_circles_updated', payload);
  }
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.length === 0) return true;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const u = new URL(origin);
    const host = String(u.hostname || '').toLowerCase();
    // Browsers treat http://localhost:<p> and http://127.0.0.1:<p> as different origins; Expo web
    // may open either. If one loopback form is allowlisted, accept the other (same port).
    if (host === 'localhost' || host === '127.0.0.1') {
      const p = u.port ? `:${u.port}` : '';
      const altHost = host === 'localhost' ? '127.0.0.1' : 'localhost';
      const altOrigin = `${u.protocol}//${altHost}${p}`;
      if (ALLOWED_ORIGINS.includes(altOrigin)) return true;
    }
    // Expo / Vite / etc. bind arbitrary loopback ports (8003, 8010, 5173…). Listing every port in
    // CORS_ORIGINS is brittle. Remote sites cannot forge Origin: http://localhost:*.
    if (
      (host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '[::1]' ||
        host === '::1') &&
      (u.protocol === 'http:' || u.protocol === 'https:')
    ) {
      return true;
    }
    // Allow Circle-owned web fronts without having to list every subdomain.
    if (host === 'thecircleplatform.org' || host.endsWith('.thecircleplatform.org')) return true;
    // Allow Fly-hosted web clients (preview/prod).
    if (host.endsWith('.fly.dev')) return true;
  } catch {
    /* non-URL origin */
  }
  return false;
}

const app = express();
app.set('trust proxy', true);
app.use((req, res, next) => {
  const lim = hit(`api:${clientKey(req)}`, { windowMs: 10_000, max: 180 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  return next();
});
app.use((req, res, next) => {
  const forceHttps = getServerEnv().forceHttps;
  if (!forceHttps) return next();
  // Fly.io (and other proxies) hit /health over plain HTTP on the internal port.
  if (req.path === '/health') return next();
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  if (proto === 'https') return next();
  if (req.hostname === 'localhost' || req.hostname === '127.0.0.1') return next();
  return res.status(400).json({ ok: false, error: 'https_required' });
});
app.use(
  cors({
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin)) return cb(null, true);
      return cb(new Error('cors_blocked'));
    },
    credentials: true,
  })
);

/** Browser → Circle → R2 (avoids CORS on *.r2.cloudflarestorage.com presigned PUT). */
const rawR2ProxyBody = express.raw({
  limit: 128 * 1024 * 1024,
  type: () => true,
});
app.post('/api/r2/proxy-upload/:token', rawR2ProxyBody, async (req, res) => {
  if (!r2.isR2Configured()) {
    return res.status(503).json({ ok: false, error: 'R2 not configured' });
  }
  try {
    const slot = proxyTokens.take(req.params.token);
    if (!slot) {
      return res.status(404).json({
        ok: false,
        error: 'invalid_or_expired_upload_token',
        hint: 'Token expired, tampered, or from an older deploy. Try the upload again.',
      });
    }
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || []);
    if (body.length === 0) {
      return res.status(400).json({ ok: false, error: 'empty_body' });
    }
    await r2.uploadObjectBytes({
      key: slot.key,
      contentType: slot.contentType,
      body,
    });
    const publicBase = r2.getNormalizedR2PublicBase();
    const publicUrl = `${publicBase}/${slot.key}`;
    return res.status(200).json({ ok: true, publicUrl });
  } catch (e) {
    console.error('[r2 proxy-upload]', e);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'proxy_upload_failed' });
    }
  }
});

app.use(express.json({ limit: '14mb' }));
app.use(express.urlencoded({ extended: false }));

app.use('/api/auth', createAuthRouter());
app.use('/api/admin', requireAuth(), requireAdmin(), createAdminRouter());

const DEFAULT_PUBLIC_HOMEPAGE = {
  title: 'Circle',
  subtitle: 'One place to talk, share, and stay connected.',
  description:
    'Join communities, jump into voice rooms, and keep your closest circles together in one app.',
  downloads: [
    { label: 'Google Play', url: '#' },
    { label: 'App Store', url: '#' },
    { label: 'Direct APK', url: '#' },
    { label: 'Use on Web', url: '/login' },
  ],
  contacts: [
    {
      type: 'email',
      label: 'Email',
      value: 'support@circle.app',
      url: 'mailto:support@circle.app',
    },
    { type: 'whatsapp', label: 'WhatsApp', value: '+0000000000', url: '#' },
    { type: 'instagram', label: 'Instagram', value: '@circle', url: '#' },
    { type: 'x', label: 'X', value: '@circle', url: '#' },
    { type: 'discord', label: 'Discord', value: 'Circle Community', url: '#' },
  ],
};

function readPublicHomepageConfig() {
  const raw = getServerEnv().publicHomepageConfigJson;
  if (!raw) return DEFAULT_PUBLIC_HOMEPAGE;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PUBLIC_HOMEPAGE;
    return {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim()
          : DEFAULT_PUBLIC_HOMEPAGE.title,
      subtitle:
        typeof parsed.subtitle === 'string' && parsed.subtitle.trim()
          ? parsed.subtitle.trim()
          : DEFAULT_PUBLIC_HOMEPAGE.subtitle,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim()
          : DEFAULT_PUBLIC_HOMEPAGE.description,
      downloads: Array.isArray(parsed.downloads) ? parsed.downloads : DEFAULT_PUBLIC_HOMEPAGE.downloads,
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : DEFAULT_PUBLIC_HOMEPAGE.contacts,
    };
  } catch {
    return DEFAULT_PUBLIC_HOMEPAGE;
  }
}

app.get('/api/public/homepage', (_req, res) => {
  res.status(200).json(readPublicHomepageConfig());
});

app.get('/api/public/cms', async (_req, res) => {
  try {
    const data = await adminService.getCmsBundle();
    const downloadLinks = await adminService.getConfig('web.downloadLinks', []);
    const pricingPlans = await adminService.getConfig('web.pricingPlans', []);
    const faqItems = await adminService.getConfig('web.faqItems', []);
    const teamMembers = await adminService.getConfig('web.teamMembers', []);
    return res.status(200).json({
      ok: true,
      data: {
        ...data,
        downloadLinks: Array.isArray(downloadLinks) ? downloadLinks : [],
        pricingPlans: Array.isArray(pricingPlans) ? pricingPlans : [],
        faqItems: Array.isArray(faqItems) ? faqItems : [],
        teamMembers: Array.isArray(teamMembers) ? teamMembers : [],
      },
    });
  } catch (e) {
    console.error('[public cms]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/public/whats-new', async (_req, res) => {
  try {
    const items = await adminService.listPublicWhatsNewPosts({ limit: 40 });
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[public whats-new]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/public/track', async (req, res) => {
  const body = req.body || {};
  const eventName = typeof body.eventName === 'string' ? body.eventName.trim() : '';
  const eventProps = body.eventProps && typeof body.eventProps === 'object' ? body.eventProps : {};
  if (!eventName) return res.status(400).json({ ok: false, error: 'missing_event_name' });
  try {
    await analyticsService.trackEvent({
      userId: null,
      eventName,
      payload: { ...eventProps, source: 'public_homepage' },
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[public track]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/**
 * Non-secret client hints from Fly secrets (voice worker URL, whether Gemini is configured).
 * Mirrors Expo `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` when stored as REALTIME_VOICE_WORKER_URL or EXPO_PUBLIC_* on this host.
 */
app.get('/api/public/client-features', (_req, res) => {
  const e = getServerEnv();
  return res.status(200).json({
    ok: true,
    realtimeVoiceWorkerUrl: e.realtimeVoiceWorkerUrl || null,
    geminiConfigured: Boolean(e.gemini.apiKey),
  });
});

app.post('/api/licenses/purchase', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const out = await licenseService.purchaseFeatureLicense({
      userId: req.circleUserId,
      featureIds: body.featureIds,
      packageId: body.packageId,
    });
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'UNAUTHORIZED') return res.status(401).json({ ok: false, error: 'unauthorized' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[license purchase]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/licenses/mine', requireAuth(), async (req, res) => {
  try {
    const items = await licenseService.listMyLicenses({ userId: req.circleUserId });
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[licenses mine]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

function validateMediaUrls(body) {
  const host = r2.parseAllowedPublicHost();
  if (body.type === 'image' || body.type === 'video') {
    const album =
      body.type === 'image' && Array.isArray(body.imageAlbum) ? body.imageAlbum : null;
    if (album && album.length >= 2) {
      const slice = album.slice(0, 12);
      for (const url of slice) {
        const u = typeof url === 'string' ? url.trim() : '';
        if (!u || !r2.isAllowedMediaPublicUrl(u, host)) return false;
      }
      if (body.thumbnailUrl) {
        const t = String(body.thumbnailUrl).trim();
        if (t && !r2.isAllowedMediaPublicUrl(t, host)) return false;
      }
      return true;
    }
    const u = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim() : '';
    if (!u || !r2.isAllowedMediaPublicUrl(u, host)) return false;
    if (body.thumbnailUrl) {
      const t = String(body.thumbnailUrl).trim();
      if (t && !r2.isAllowedMediaPublicUrl(t, host)) return false;
    }
    return true;
  }
  if (body.type === 'voice' && body.mediaUrl) {
    const u = String(body.mediaUrl).trim();
    if (!r2.isAllowedMediaPublicUrl(u, host)) return false;
  }
  return true;
}

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'circle',
    port: PORT,
    r2: r2.isR2Configured(),
    database: 'postgresql',
  });
});

app.get('/api/circles', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 10;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const circles = await circleSpaceService.listDiscoverCircles(req.circleUserId, { limit, search });
    res.status(200).json({ ok: true, circles });
  } catch (e) {
    console.error('[circles discover]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/my-application', requireAuth(), async (req, res) => {
  try {
    const application = await creatorStudioService.getMyApplication(req.circleUserId);
    res.status(200).json({ ok: true, application });
  } catch (e) {
    console.error('[creator studio my application]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/eligibility', requireAuth(), async (req, res) => {
  try {
    const out = await creatorStudioService.getEligibility(req.circleUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[creator studio eligibility]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/portal', requireAuth(), async (req, res) => {
  try {
    const out = await creatorStudioService.getPortal(req.circleUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[creator studio portal]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/creator-studio/draft', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_draft:${req.circleUserId}`, { windowMs: 60_000, max: 20 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.saveDraft(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[creator studio draft]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/submit', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_submit:${req.circleUserId}`, { windowMs: 60_000, max: 6 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.submitFinal(req.circleUserId);
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'ALREADY_APPROVED') return res.status(409).json({ ok: false, error: 'already_approved' });
    console.error('[creator studio submit]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/creator-studio/application', requireAuth(), async (req, res) => {
  try {
    await creatorStudioService.deleteMyApplication(req.circleUserId);
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'TOO_LATE') return res.status(409).json({ ok: false, error: 'too_late' });
    console.error('[creator studio delete]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/apply', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_apply:${req.circleUserId}`, { windowMs: 60_000, max: 6 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.submitApplication(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'ALREADY_APPROVED') return res.status(409).json({ ok: false, error: 'already_approved' });
    console.error('[creator studio apply]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/circles', requireAuth(), async (req, res) => {
  try {
    const circles = await adminService.listCreatorAssignedCircles(req.circleUserId, {
      limit: Number(req.query.limit) || 80,
    });
    return res.status(200).json({ ok: true, circles });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[creator studio circles list]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/circles', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circle = await adminService.createCircleAsCreator({
      actorUserId: req.circleUserId,
      id: body.id,
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    return res.status(200).json({ ok: true, circle });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[creator studio circles create]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/creator-studio/circles/:circleId', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circle = await adminService.updateAssignedCircleAsCreator(req.circleUserId, req.params.circleId, {
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    return res.status(200).json({ ok: true, circle });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[creator studio circles update]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/live', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const windowMs = Number(req.query.windowMs) || 2 * 60 * 60 * 1000;
    const rooms = await circleSpaceService.listLiveVoiceRooms(req.circleUserId, {
      limit,
      windowMs,
    });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[voice rooms live]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/active', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const rooms = await circleSpaceService.listActiveVoiceRooms(req.circleUserId, { limit });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[voice rooms active]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/start', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circleId = typeof body.circleId === 'string' ? body.circleId : 'main';
    const room = await circleSpaceService.startVoiceRoom(req.circleUserId, circleId, 'voice');
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[voice rooms start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/video-rooms/active', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const rooms = await circleSpaceService.listActiveVoiceRooms(req.circleUserId, { limit, kind: 'video' });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[video rooms active]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/start', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circleId = typeof body.circleId === 'string' ? body.circleId : 'main';
    const room = await circleSpaceService.startVoiceRoom(req.circleUserId, circleId, 'video');
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[video rooms start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/:roomId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    console.error('[video rooms join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/:roomId/leave', requireAuth(), async (req, res) => {
  try {
    await circleSpaceService.leaveVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[video rooms leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/video-rooms/:roomId/participants', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.listVoiceRoomParticipants(req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[video rooms participants]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    console.error('[voice rooms join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/leave', requireAuth(), async (req, res) => {
  try {
    await circleSpaceService.leaveVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[voice rooms leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/:roomId/participants', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.listVoiceRoomParticipants(req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[voice rooms participants]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/host-actions', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const action = typeof body.action === 'string' ? body.action : '';
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
    const out = await circleSpaceService.moderateVoiceRoom(req.circleUserId, req.params.roomId, action, targetUserId);
    emitVoiceHostModeration({
      roomId: out.roomId,
      action: out.action,
      actorUserId: req.circleUserId,
      targetUserId: out.targetUserId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[voice rooms host actions]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/:roomId/host-actions', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const action = typeof body.action === 'string' ? body.action : '';
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
    const out = await circleSpaceService.moderateVoiceRoom(req.circleUserId, req.params.roomId, action, targetUserId);
    emitVoiceHostModeration({
      roomId: out.roomId,
      action: out.action,
      actorUserId: req.circleUserId,
      targetUserId: out.targetUserId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[video rooms host actions]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

function buildWebRtcIceServers() {
  const raw = process.env.WEBRTC_ICE_SERVERS_JSON;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const j = JSON.parse(raw);
      if (Array.isArray(j) && j.length) return j;
    } catch {
      /* ignore bad JSON */
    }
  }
  const turnUrl = typeof process.env.WEBRTC_TURN_URL === 'string' ? process.env.WEBRTC_TURN_URL.trim() : '';
  const turnUser = typeof process.env.WEBRTC_TURN_USERNAME === 'string' ? process.env.WEBRTC_TURN_USERNAME.trim() : '';
  const turnCred = typeof process.env.WEBRTC_TURN_CREDENTIAL === 'string' ? process.env.WEBRTC_TURN_CREDENTIAL.trim() : '';
  const out = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (turnUrl && turnUser) {
    out.push({
      urls: turnUrl,
      username: turnUser,
      credential: turnCred || undefined,
    });
  }
  return out;
}

app.get('/api/webrtc/ice', requireAuth(), async (_req, res) => {
  try {
    res.status(200).json({ ok: true, iceServers: buildWebRtcIceServers() });
  } catch (e) {
    console.error('[webrtc ice]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/me/call-prefs', requireAuth(), async (req, res) => {
  try {
    const p = await userCallPrefsService.getUserCallPrefs(req.circleUserId);
    res.status(200).json({ ok: true, prefs: userCallPrefsService.toApi(p) });
  } catch (e) {
    console.error('[call-prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/me/call-prefs', requireAuth(), async (req, res) => {
  try {
    const prefs = await userCallPrefsService.patchUserCallPrefs(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, prefs });
  } catch (e) {
    console.error('[call-prefs patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/start', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.startCall(req.circleUserId, {
      chatId: req.body?.chatId,
      kind: req.body?.kind,
      callerDisplayName: req.body?.callerDisplayName,
    });
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({
        ok: false,
        error: out.error || 'error',
        ...(typeof out.retryAfterMs === 'number' ? { retryAfterMs: out.retryAfterMs } : {}),
      });
    }
    res.status(200).json({
      ok: true,
      callId: out.callId,
      signalingRoomId: out.signalingRoomId,
      calleeUserId: out.calleeUserId,
    });
  } catch (e) {
    console.error('[dm-calls start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/accept', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.acceptCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true, signalingRoomId: out.signalingRoomId });
  } catch (e) {
    console.error('[dm-calls accept]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/decline', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.declineCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls decline]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/cancel', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.cancelCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls cancel]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/end', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.endCall(req.circleUserId, req.params.callId, req.body || {});
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls end]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice/dm/ring', requireAuth(), async (req, res) => {
  try {
    const lim = hit(`dm_voice_ring:${req.circleUserId}`, { max: 40, windowMs: 60_000 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    const peerUserId = typeof req.body?.peerUserId === 'string' ? req.body.peerUserId.trim() : '';
    const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
    const callerDisplayName =
      typeof req.body?.callerDisplayName === 'string' ? req.body.callerDisplayName.trim().slice(0, 80) : '';
    if (!peerUserId.trim() || !meetingId.trim()) {
      return res.status(400).json({ ok: false, error: 'bad_payload' });
    }
    if (peerUserId === req.circleUserId) {
      return res.status(400).json({ ok: false, error: 'cannot_ring_self' });
    }
    if (!circleSocketIo) {
      return res.status(503).json({ ok: false, error: 'socket_unavailable' });
    }
    circleSocketIo.to(`user:${peerUserId}`).emit('dm_voice_invite', {
      meetingId,
      callerUserId: req.circleUserId,
      callerDisplayName: callerDisplayName || 'Someone',
    });
    return res.json({ ok: true });
  } catch (e) {
    console.error('[voice dm ring]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/test/ensure', requireAuth(), async (req, res) => {
  try {
    const room = await circleSpaceService.ensureAiCircleTestRoom(req.circleUserId);
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[voice rooms test ensure]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/home', requireAuth(), async (req, res) => {
  try {
    const mode = req.query.mode === 'following' ? 'following' : 'for_you';
    const limit = Number(req.query.limit) || 20;
    const feed = await feedService.listHomeFeed({ userId: req.circleUserId, mode, limit });
    const circles = await circleSpaceService.listDiscoverCircles(req.circleUserId, { limit: 6, search: '' });
    const notifications = await notificationService.listNotifications({
      userId: req.circleUserId,
      limit: 3,
    });
    res.status(200).json({
      ok: true,
      mode,
      feed,
      modules: {
        recommendedCircles: circles,
        notifications,
      },
    });
  } catch (e) {
    console.error('[home feed]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/drops/:postId/replies', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 80;
    const items = await dropsService.listReplies({ postId: req.params.postId, limit });
    res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[drops replies list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/drops/feed', requireAuth(), async (req, res) => {
  try {
    const modeRaw = typeof req.query.mode === 'string' ? req.query.mode : 'for_you';
    const mode = dropsService.normalizeFeedMode(modeRaw);
    const limit = Number(req.query.limit) || 20;
    const topic = typeof req.query.topic === 'string' ? req.query.topic : null;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const circleId = typeof req.query.circleId === 'string' ? req.query.circleId.trim() : '';
    const out = await dropsService.listDropsFeed({
      userId: req.circleUserId,
      mode,
      limit,
      topic,
      cursor,
      circleId: circleId || null,
    });
    res.status(200).json({ ok: true, mode, ...out });
  } catch (e) {
    console.error('[drops feed]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

async function handleCreateDrop(req, res) {
  const lim = hit(`drops:create:${req.circleUserId}`, { windowMs: 60_000, max: 20 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const body = req.body || {};
    const postId = await dropsService.createDrop({
      userId: req.circleUserId,
      text: body.text,
      imageUrl: body.imageUrl,
      imageUrls: body.imageUrls,
      videoUrl: body.videoUrl,
      videoDurationMs: body.videoDurationMs,
      circleId: body.circleId,
      visibility: body.visibility,
      languageCode: body.languageCode,
      postType: body.postType,
      payload: body.payload,
    });
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'drop_created',
      payload: { postId },
    });
    const followerRows = await many(
      `SELECT follower_user_id FROM follows WHERE target_user_id = ? ORDER BY created_at DESC LIMIT 80`,
      [req.circleUserId]
    );
    const teaser = typeof body.text === 'string' ? body.text.trim().slice(0, 96) : '';
    for (const row of followerRows) {
      const followerId = String(row.follower_user_id || '');
      if (!followerId || followerId === req.circleUserId) continue;
      await notificationService.createNotification({
        userId: followerId,
        kind: 'drop_new_from_circled',
        title: 'New Drop from a creator you circled',
        body: teaser || 'A creator you follow posted a new Drop.',
        actorUserId: req.circleUserId,
      });
    }
    if (circleSocketIo) {
      circleSocketIo.emit('drops_feed_updated', {
        postId,
        authorUserId: req.circleUserId,
        at: Date.now(),
      });
    }
    res.status(200).json({ ok: true, postId });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'COOLDOWN') return res.status(429).json({ ok: false, error: 'cooldown' });
    if (e.code === 'POSTING_MUTED' || e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'posting_forbidden' });
    }
    console.error('[drops create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
}

app.post('/api/drops', requireAuth(), handleCreateDrop);
app.post('/api/drops/create', requireAuth(), handleCreateDrop);

app.post('/api/drops/:postId/like', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.toggleLike({ userId: req.circleUserId, postId: req.params.postId });
    if (out.liked) {
      const postMeta = await one(
        `SELECT id, author_user_id, text FROM posts WHERE id = ? LIMIT 1`,
        [req.params.postId]
      );
      const authorUserId = String(postMeta?.author_user_id || '');
      if (authorUserId && authorUserId !== req.circleUserId) {
        await notificationService.createNotification({
          userId: authorUserId,
          kind: 'drop_liked',
          title: 'Someone liked your Drop',
          body: String(postMeta?.text || '').trim().slice(0, 96) || 'Your Drop is getting engagement.',
          actorUserId: req.circleUserId,
        });
      }
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[drops like]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/save', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.toggleSave({ userId: req.circleUserId, postId: req.params.postId });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[drops save]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/drops/:postId', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.updateDrop({
      userId: req.circleUserId,
      postId: req.params.postId,
      text: req.body?.text,
    });
    if (circleSocketIo) {
      circleSocketIo.emit('drops_feed_updated', {
        postId: req.params.postId,
        authorUserId: req.circleUserId,
        at: Date.now(),
      });
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[drops edit]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/drops/:postId', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.deleteDrop({
      userId: req.circleUserId,
      postId: req.params.postId,
    });
    if (circleSocketIo) {
      circleSocketIo.emit('drops_feed_updated', {
        postId: req.params.postId,
        authorUserId: req.circleUserId,
        deleted: true,
        at: Date.now(),
      });
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[drops delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/reply', requireAuth(), async (req, res) => {
  const lim = hit(`drops:reply:${req.circleUserId}`, { windowMs: 60_000, max: 60 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const out = await dropsService.addReply({
      userId: req.circleUserId,
      postId: req.params.postId,
      body: req.body?.body,
      imageUrl: req.body?.imageUrl,
    });
    const postMeta = await one(
      `SELECT id, author_user_id, text FROM posts WHERE id = ? LIMIT 1`,
      [req.params.postId]
    );
    const authorUserId = String(postMeta?.author_user_id || '');
    if (authorUserId && authorUserId !== req.circleUserId) {
      await notificationService.createNotification({
        userId: authorUserId,
        kind: 'drop_replied',
        title: 'Someone replied to your Drop',
        body: String(req.body?.body || '').trim().slice(0, 96) || 'You have a new reply.',
        actorUserId: req.circleUserId,
      });
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops reply]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/report', requireAuth(), async (req, res) => {
  const lim = hit(`drops:report:${req.circleUserId}`, { windowMs: 60_000, max: 30 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const out = await dropsService.reportDrop({
      reporterUserId: req.circleUserId,
      postId: req.params.postId,
      reasonCode: req.body?.reasonCode || req.body?.reason,
      details: req.body?.details,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[drops report]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/poll-vote', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.votePoll({
      userId: req.circleUserId,
      postId: req.params.postId,
      optionId: req.body?.optionId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops poll vote]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/redrop', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.redrop({ userId: req.circleUserId, postId: req.params.postId });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[drops redrop]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/join-circle', requireAuth(), async (req, res) => {
  try {
    const circleId = typeof req.body?.circleId === 'string' ? req.body.circleId : '';
    if (!circleId.trim()) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.joinCircle(req.circleUserId, circleId);
    const canon = await circleSpaceService.getCircleCanonicalId(circleId);
    if (canon && circleSocketIo) {
      const mc = await circleSpaceService.getCircleMemberCount(canon);
      emitCircleLiveUpdate(canon, {
        memberCount: mc,
        ...(!out.alreadyMember ? { memberPulseAt: Date.now() } : {}),
      });
    }
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'drop_join_circle',
      payload: { circleId },
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[drops join circle]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/follows/:targetUserId', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.toggleFollow({
      userId: req.circleUserId,
      targetUserId: req.params.targetUserId,
    });
    void emitProfileCircleStatsUpdate(req.circleUserId, req.params.targetUserId, Boolean(out.following ?? out.circled)).catch(
      (e) => console.warn('[profile circles updated]', e instanceof Error ? e.message : e)
    );
    if (Boolean(out.following ?? out.circled) && req.params.targetUserId !== req.circleUserId) {
      await notificationService.createNotification({
        userId: req.params.targetUserId,
        kind: 'drop_circled_you',
        title: 'Someone circled you',
        body: 'Your creator graph is growing.',
        actorUserId: req.circleUserId,
      });
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops follow]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/users/:targetUserId/circle', requireAuth(), async (req, res) => {
  try {
    const target = req.params.targetUserId;
    const ex = await one(
      `SELECT 1 FROM follows WHERE follower_user_id = ? AND target_user_id = ? LIMIT 1`,
      [req.circleUserId, target]
    );
    if (!ex) {
      await dropsService.toggleFollow({ userId: req.circleUserId, targetUserId: target });
    }
    void emitProfileCircleStatsUpdate(req.circleUserId, target, true).catch((e) =>
      console.warn('[profile circles updated]', e instanceof Error ? e.message : e)
    );
    if (target !== req.circleUserId) {
      await notificationService.createNotification({
        userId: target,
        kind: 'drop_circled_you',
        title: 'Someone circled you',
        body: 'Your creator graph is growing.',
        actorUserId: req.circleUserId,
      });
    }
    res.status(200).json({ ok: true, circled: true, following: true });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[users circle]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/users/:targetUserId/circle', requireAuth(), async (req, res) => {
  try {
    const target = req.params.targetUserId;
    const ex = await one(
      `SELECT 1 FROM follows WHERE follower_user_id = ? AND target_user_id = ? LIMIT 1`,
      [req.circleUserId, target]
    );
    if (ex) {
      await dropsService.toggleFollow({ userId: req.circleUserId, targetUserId: target });
    }
    void emitProfileCircleStatsUpdate(req.circleUserId, target, false).catch((e) =>
      console.warn('[profile circles updated]', e instanceof Error ? e.message : e)
    );
    res.status(200).json({ ok: true, circled: false, following: false });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[users uncircle]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/drops/suggestions/circles', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 4;
    const items = await dropsService.listSuggestedCircles({ userId: req.circleUserId, limit });
    res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[drops suggestions circles]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/feed/posts', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const postId = await feedService.createFeedPost({
      authorUserId: req.circleUserId,
      title: body.title,
      subtitle: body.subtitle,
      kind: body.kind,
      mediaUrl: body.mediaUrl,
      circleSlug: body.circleSlug,
    });
    await notificationService.createNotification({
      userId: req.circleUserId,
      kind: 'post_published',
      title: 'Your post is live',
      body: 'People can now discover your content in the feed.',
      actorUserId: req.circleUserId,
    });
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'feed_post_created',
      payload: { postId },
    });
    res.status(200).json({ ok: true, postId });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[feed create post]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/notifications', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const items = await notificationService.listNotifications({
      userId: req.circleUserId,
      limit,
    });
    res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[notifications list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/push/expo-token', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const expoPushToken = body.expoPushToken ?? body.token;
    const platform = typeof body.platform === 'string' ? body.platform : '';
    const out = await pushService.upsertExpoPushToken(req.circleUserId, expoPushToken, platform);
    if (!out.ok) {
      return res.status(400).json({ ok: false, error: 'invalid_token' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[push expo-token]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/push/expo-token', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const expoPushToken = body.expoPushToken ?? body.token;
    await pushService.removeExpoPushToken(req.circleUserId, expoPushToken);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[push expo-token delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/push/debug/mine', requireAuth(), async (req, res) => {
  try {
    const rows = await pushService.listUserPushTokens(req.circleUserId);
    const tokens = rows.map((r) => {
      const token = String(r.expoPushToken || '');
      const suffix = token.length > 14 ? token.slice(-14) : token;
      return {
        tokenSuffix: suffix,
        platform: r.platform,
        updatedAt: r.updatedAt,
      };
    });
    res.status(200).json({ ok: true, count: tokens.length, tokens });
  } catch (e) {
    console.error('[push debug mine]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/moderation/reports', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const reportId = await moderationService.createReport({
      reporterUserId: req.circleUserId,
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      details: body.details,
      reasonCode: body.reasonCode,
    });
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'moderation_report_created',
      payload: { reportId, targetType: body.targetType },
    });
    res.status(200).json({ ok: true, reportId });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[moderation report]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/circles/:circleId/context', requireAuth(), async (req, res) => {
  try {
    const ctx = await circleSpaceService.getCircleContext(req.params.circleId, req.circleUserId);
    res.status(200).json({ ok: true, ...ctx });
  } catch (e) {
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[circle context]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/circles/:circleId/reviews', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit || 30);
    const rows = await circleSpaceService.listCircleReviews(req.params.circleId, { limit });
    res.status(200).json({ ok: true, reviews: rows });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[circle reviews list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/circles/:circleId/reviews', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.createCircleReview(req.circleUserId, req.params.circleId, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[circle review create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/circles/:circleId/comments', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit || 50);
    const rows = await circleSpaceService.listCircleComments(req.params.circleId, { limit });
    res.status(200).json({ ok: true, comments: rows });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[circle comments list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/circles/:circleId/comments', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.createCircleComment(req.circleUserId, req.params.circleId, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[circle comment create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/circles/:circleId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinCircle(req.circleUserId, req.params.circleId);
    const canon = await circleSpaceService.getCircleCanonicalId(req.params.circleId);
    if (canon && circleSocketIo) {
      const mc = await circleSpaceService.getCircleMemberCount(canon);
      emitCircleLiveUpdate(canon, {
        memberCount: mc,
        ...(!out.alreadyMember ? { memberPulseAt: Date.now() } : {}),
      });
    }
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[circle join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/circles/:circleId/leave', requireAuth(), async (req, res) => {
  try {
    await circleSpaceService.leaveCircle(req.circleUserId, req.params.circleId);
    const canon = await circleSpaceService.getCircleCanonicalId(req.params.circleId);
    if (canon && circleSocketIo) {
      const mc = await circleSpaceService.getCircleMemberCount(canon);
      emitCircleLiveUpdate(canon, { memberCount: mc });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[circle leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm/open', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = body.peerUserId ?? body.userId;
    if (typeof peer === 'string' && peer.startsWith('support:')) {
      const supportTarget = peer.slice('support:'.length).trim();
      const out = await circleSpaceService.openOrCreateSupportThread(req.circleUserId, supportTarget);
      return res.status(200).json({ ok: true, ...out });
    }
    const out = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[dm open]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/support/open', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String((req.body || {}).targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.openOrCreateSupportThread(req.circleUserId, targetUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') return res.status(400).json({ ok: false, error: 'bad_peer' });
    if (e.code === 'PEER_NOT_FOUND') return res.status(404).json({ ok: false, error: 'peer_not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[support open]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

function mapAutoDeleteToSec(v) {
  if (v === '1d' || v === 86400) return 86400;
  if (v === '7d' || v === 604800) return 604800;
  return 0;
}

app.get('/api/dm/prefs', requireAuth(), async (req, res) => {
  try {
    const peer = typeof req.query.peerUserId === 'string' ? req.query.peerUserId.trim() : '';
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm/prefs', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = String(body.peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    const autoIn = body.autoDelete;
    const autoDeleteSec =
      autoIn !== undefined && autoIn !== null ? mapAutoDeleteToSec(autoIn) : undefined;
    await dmPrefsService.upsertMemberPref(req.circleUserId, open.chatId, {
      autoDeleteSec: typeof autoDeleteSec === 'number' ? autoDeleteSec : undefined,
      disableSharing: typeof body.disableSharing === 'boolean' ? body.disableSharing : undefined,
    });
    const dmPrefs = await dmPrefsService.getSummaryForViewer(open.chatId, req.circleUserId);
    res.status(200).json({ ok: true, chatId: open.chatId, dmPrefs });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    console.error('[dm prefs post]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm/secret', requireAuth(), async (req, res) => {
  try {
    const peer = String((req.body || {}).peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    await dmPrefsService.markSecretChat(open.chatId, req.circleUserId);
    const dmPrefs = await dmPrefsService.getSummaryForViewer(open.chatId, req.circleUserId);
    res.status(200).json({ ok: true, chatId: open.chatId, isSecret: true, dmPrefs });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm secret]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm/gift', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = String(body.peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const emoji = String(body.emoji || '🎁').trim().slice(0, 16) || '🎁';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    await dmPrefsService.recordGift({
      chatId: open.chatId,
      fromUserId: req.circleUserId,
      toUserId: peer,
      emoji,
      note,
    });
    await notificationService.createNotification({
      userId: peer,
      kind: 'dm_gift',
      title: 'You received a gift',
      body: note || `Someone sent you ${emoji}`,
      actorUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm gift]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

const BG_USER_ID_RE = /^BG\d{9}$/i;

app.get('/api/users/lookup-by-circle-id', requireAuth(), async (req, res) => {
  try {
    const circleId = typeof req.query.circleId === 'string' ? req.query.circleId.trim() : '';
    if (!BG_USER_ID_RE.test(circleId)) {
      return res.status(400).json({ ok: false, error: 'invalid_circle_id_format' });
    }
    const row = await circleSpaceService.lookupUserByCircleId(circleId);
    if (!row) {
      return res.status(404).json({ ok: false, error: 'user_not_found' });
    }
    if (String(row.id) === req.circleUserId) {
      return res.status(400).json({ ok: false, error: 'cannot_message_self' });
    }
    res.status(200).json({
      ok: true,
      user: {
        peerUserId: String(row.id),
        displayName:
          typeof row.display_name === 'string' && row.display_name.trim()
            ? row.display_name.trim().slice(0, 64)
            : 'Circle user',
        circleId: String(row.circle_id || '').trim(),
        avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
        gender: String(row.gender || 'other').trim().toLowerCase(),
      },
    });
  } catch (e) {
    console.error('[lookup-by-circle-id]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/discover', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const country = typeof req.query.country === 'string' ? req.query.country : '';
    const gender = typeof req.query.gender === 'string' ? req.query.gender : '';
    const language = typeof req.query.language === 'string' ? req.query.language : '';
    const users = await circleSpaceService.listDiscoverableUsersForDm(req.circleUserId, {
      limit,
      search,
      country,
      gender,
      language,
    });
    res.status(200).json({ ok: true, users });
  } catch (e) {
    console.error('[users discover]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/:targetUserId/profile', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const profile = await circleSpaceService.getUserPublicProfile(req.circleUserId, targetUserId);
    res.status(200).json({ ok: true, profile });
  } catch (e) {
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[user profile]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/:targetUserId/follows', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const mode = req.query.mode === 'followers' ? 'followers' : 'following';
    const limit = Math.min(120, Math.max(1, Number(req.query.limit) || 60));
    const users = await circleSpaceService.listUserProfileFollows(req.circleUserId, targetUserId, {
      mode,
      limit,
    });
    res.status(200).json({ ok: true, mode, users });
  } catch (e) {
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[user profile follows]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/:targetUserId/reviews', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const reviews = await circleSpaceService.listUserProfileReviews(req.circleUserId, targetUserId, { limit, offset });
    res.status(200).json({ ok: true, reviews, limit, offset });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[user profile reviews list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/users/:targetUserId/reviews', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.createOrUpdateUserProfileReview(req.circleUserId, targetUserId, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'RATE_LIMIT') return res.status(429).json({ ok: false, error: 'rate_limited' });
    console.error('[user profile review upsert]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/* Profile notes (public wall notes with images + comments) */
app.get('/api/users/:targetUserId/notes', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const rows = await many(
      `SELECT
         n.id, n.target_user_id, n.author_user_id, n.body, n.image_urls, n.is_pinned,
         n.created_at, n.updated_at,
         u.display_name AS author_name, u.avatar_url AS author_avatar_url,
         (SELECT COUNT(*) FROM user_note_comments c WHERE c.note_id = n.id AND c.moderation_state = 'visible') AS comment_count
       FROM user_notes n
       JOIN users u ON u.id = n.author_user_id
       WHERE n.target_user_id = ? AND n.moderation_state = 'visible'
       ORDER BY n.is_pinned DESC, n.created_at DESC
       LIMIT ? OFFSET ?`,
      [targetUserId, limit, offset]
    );
    const notes = rows.map((r) => ({
      id: String(r.id),
      targetUserId: String(r.target_user_id),
      authorUserId: String(r.author_user_id),
      authorName: String(r.author_name || 'Circle user'),
      authorAvatarUrl: r.author_avatar_url || null,
      body: String(r.body),
      imageUrls: safeJsonParse(r.image_urls, []),
      isPinned: Boolean(r.is_pinned),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      commentCount: Number(r.comment_count || 0),
    }));
    res.status(200).json({ ok: true, notes, limit, offset });
  } catch (e) {
    console.error('[user notes list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/users/:targetUserId/notes', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    if (targetUserId === req.circleUserId) {
      return res.status(400).json({ ok: false, error: 'cannot_note_self' });
    }
    const body = req.body || {};
    const text = String(body.body || '').trim();
    if (!text || text.length < 1) return res.status(400).json({ ok: false, error: 'body_required' });
    if (text.length > 2000) return res.status(400).json({ ok: false, error: 'body_too_long' });
    const imageUrls = Array.isArray(body.imageUrls) ? body.imageUrls.filter((u) => typeof u === 'string' && u.startsWith('http')) : [];
    if (imageUrls.length > 4) return res.status(400).json({ ok: false, error: 'too_many_images' });
    const noteId = crypto.randomUUID();
    const ts = Date.now();
    await q(
      `INSERT INTO user_notes (id, target_user_id, author_user_id, body, image_urls, is_pinned, moderation_state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [noteId, targetUserId, req.circleUserId, text, JSON.stringify(imageUrls), 0, 'visible', ts, ts]
    );
    await notificationService.createNotification({
      userId: targetUserId,
      kind: 'profile_note',
      title: 'New note on your profile',
      body: text.slice(0, 80),
      actorUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true, noteId });
  } catch (e) {
    console.error('[user note create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/notes/:noteId', requireAuth(), async (req, res) => {
  try {
    const noteId = String(req.params.noteId || '').trim();
    if (!noteId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const row = await one(`SELECT author_user_id, target_user_id FROM user_notes WHERE id = ? LIMIT 1`, [noteId]);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    const isAuthor = row.author_user_id === req.circleUserId;
    const isTarget = row.target_user_id === req.circleUserId;
    if (!isAuthor && !isTarget) return res.status(403).json({ ok: false, error: 'forbidden' });
    await q(`DELETE FROM user_notes WHERE id = ?`, [noteId]);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[user note delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/notes/:noteId/comments', requireAuth(), async (req, res) => {
  try {
    const noteId = String(req.params.noteId || '').trim();
    if (!noteId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const rows = await many(
      `SELECT
         c.id, c.note_id, c.author_user_id, c.body, c.created_at, c.updated_at,
         u.display_name AS author_name, u.avatar_url AS author_avatar_url
       FROM user_note_comments c
       JOIN users u ON u.id = c.author_user_id
       WHERE c.note_id = ? AND c.moderation_state = 'visible'
       ORDER BY c.created_at DESC
       LIMIT ? OFFSET ?`,
      [noteId, limit, offset]
    );
    const comments = rows.map((r) => ({
      id: String(r.id),
      noteId: String(r.note_id),
      authorUserId: String(r.author_user_id),
      authorName: String(r.author_name || 'Circle user'),
      authorAvatarUrl: r.author_avatar_url || null,
      body: String(r.body),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
    }));
    res.status(200).json({ ok: true, comments, limit, offset });
  } catch (e) {
    console.error('[note comments list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/notes/:noteId/comments', requireAuth(), async (req, res) => {
  try {
    const noteId = String(req.params.noteId || '').trim();
    if (!noteId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const note = await one(`SELECT target_user_id FROM user_notes WHERE id = ? LIMIT 1`, [noteId]);
    if (!note) return res.status(404).json({ ok: false, error: 'not_found' });
    const text = String(req.body?.body || '').trim();
    if (!text || text.length < 1) return res.status(400).json({ ok: false, error: 'body_required' });
    if (text.length > 1000) return res.status(400).json({ ok: false, error: 'body_too_long' });
    const commentId = crypto.randomUUID();
    const ts = Date.now();
    await q(
      `INSERT INTO user_note_comments (id, note_id, author_user_id, body, moderation_state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [commentId, noteId, req.circleUserId, text, 'visible', ts, ts]
    );
    await notificationService.createNotification({
      userId: note.target_user_id,
      kind: 'profile_note_comment',
      title: 'New comment on your note',
      body: text.slice(0, 80),
      actorUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true, commentId });
  } catch (e) {
    console.error('[note comment create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/me/blocked-users', requireAuth(), async (req, res) => {
  try {
    const users = await circleSpaceService.listMyBlockedUsers(req.circleUserId);
    res.status(200).json({ ok: true, users });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[me blocked users]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/me/account-trust', requireAuth(), async (req, res) => {
  try {
    const snap = await authService.getAccountTrustSnapshot(req.circleUserId);
    res.status(200).json({ ok: true, ...snap });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[me account trust]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/me/account-trust/refresh', requireAuth(), async (req, res) => {
  try {
    const snap = await authService.refreshAccountTrustSnapshot(req.circleUserId);
    res.status(200).json({ ok: true, ...snap });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[me account trust refresh]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/:targetUserId/drops', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 48));
    const viewerId = req.circleUserId;
    const dropItems = await dropsService.listAuthorPostsForProfile({
      viewerUserId: viewerId,
      authorUserId: targetUserId,
      limit,
    });
    res.status(200).json({ ok: true, items: dropItems });
  } catch (e) {
    console.error('[user drops]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/users/:targetUserId/block', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.blockUser(req.circleUserId, targetUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    console.error('[user block]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/users/:targetUserId/block', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.unblockUser(req.circleUserId, targetUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[user unblock]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-chats/by-circle-id', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circleId = typeof body.circleId === 'string' ? body.circleId.trim() : '';
    if (!BG_USER_ID_RE.test(circleId)) {
      return res.status(400).json({ ok: false, error: 'invalid_circle_id_format' });
    }
    const out = await circleSpaceService.openPrivateChatByCircleId(req.circleUserId, circleId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[private-chats by-circle-id]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/dm', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const rows = await circleSpaceService.listDmChats(req.circleUserId, { limit, search });
    res.status(200).json({ ok: true, chats: rows });
  } catch (e) {
    console.error('[dm list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/** Remove a 1:1 DM from the viewer’s list (server-backed; see `dm_chat_member_prefs.hidden_from_list`). */
app.post('/api/dm/hide', requireAuth(), async (req, res) => {
  try {
    const peerUserId =
      typeof req.body?.peerUserId === 'string'
        ? req.body.peerUserId.trim()
        : typeof req.body?.peer_user_id === 'string'
          ? req.body.peer_user_id.trim()
          : '';
    if (!peerUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.hideDmFromList(req.circleUserId, peerUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[dm hide]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/user-groups', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 40;
    const groups = await userGroupService.listUserGroupsForUser(req.circleUserId, { limit });
    res.status(200).json({ ok: true, groups });
  } catch (e) {
    console.error('[user-groups list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/user-groups/by-chat/:chatId/context', requireAuth(), async (req, res) => {
  try {
    const ctx = await userGroupService.getUserGroupContext(req.circleUserId, req.params.chatId);
    if (!ctx) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, ...ctx });
  } catch (e) {
    console.error('[user-groups context]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/user-groups/by-chat/:chatId/members', requireAuth(), async (req, res) => {
  try {
    const members = await userGroupService.listUserGroupMembers(req.circleUserId, req.params.chatId);
    if (members === null) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    res.status(200).json({ ok: true, members });
  } catch (e) {
    console.error('[user-groups members]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/user-groups/by-chat/:chatId', requireAuth(), async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const out = await userGroupService.renameUserGroup(req.circleUserId, req.params.chatId, title);
    res.status(200).json({ ok: true, title: out.title });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_found') return res.status(404).json({ ok: false, error: 'not_found' });
    if (code === 'not_creator') return res.status(403).json({ ok: false, error: 'not_creator' });
    if (code === 'bad_request') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[user-groups rename]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/user-groups', requireAuth(), async (req, res) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title : '';
    const memberCircleIds = Array.isArray(req.body?.memberCircleIds) ? req.body.memberCircleIds : [];
    const out = await userGroupService.createUserGroup(req.circleUserId, { title, memberCircleIds });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'need_peer') return res.status(400).json({ ok: false, error: 'need_peer' });
    if (code === 'too_many_members') return res.status(400).json({ ok: false, error: 'too_many_members' });
    console.error('[user-groups create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/user-groups/by-chat/:chatId/members', requireAuth(), async (req, res) => {
  try {
    const circleId = typeof req.body?.circleId === 'string' ? req.body.circleId : '';
    const out = await userGroupService.addMemberToUserGroup(req.circleUserId, req.params.chatId, circleId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    if (code === 'peer_not_found') return res.status(404).json({ ok: false, error: 'peer_not_found' });
    if (code === 'bad_peer') return res.status(400).json({ ok: false, error: 'bad_peer' });
    if (code === 'too_many_members') return res.status(400).json({ ok: false, error: 'too_many_members' });
    console.error('[user-groups add member]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/user-groups/by-chat/:chatId/leave', requireAuth(), async (req, res) => {
  try {
    await userGroupService.leaveUserGroup(req.circleUserId, req.params.chatId);
    res.status(200).json({ ok: true });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_found') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[user-groups leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/session', async (req, res) => {
  try {
    const body = req.body || {};
    const out = await messageService.bootstrapSession({
      userId: typeof body.userId === 'string' ? body.userId : null,
      displayName: body.displayName,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[session]', e);
    res.status(500).json({ ok: false, error: 'session_failed' });
  }
});

app.post('/api/chats/:chatId/mark-read', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    const isDm = (await messageService.getDmPeerLastReadAt(req.circleUserId, chatId)) != null;
    const out = await messageService.markChatRead(req.circleUserId, chatId);
    if (!out.ok) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    if (isDm && circleSocketIo) {
      circleSocketIo.to(`chat:${chatId}`).emit('dm_read_state', {
        chatId,
        readerUserId: req.circleUserId,
        readAt: out.readAt,
      });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[mark-read]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/chats/:chatId/messages', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const limit = Number(req.query.limit) || 80;
    const before =
      typeof req.query.before === 'string' && req.query.before.length > 0
        ? req.query.before
        : null;
    const messages = await messageService.listMessages(chatId, {
      limit,
      before,
      viewerUserId: req.circleUserId,
    });
    const dmPeerLastReadAt = await messageService.getDmPeerLastReadAt(req.circleUserId, chatId);
    res.status(200).json({
      ok: true,
      messages,
      ...(dmPeerLastReadAt != null ? { dmPeerLastReadAt } : {}),
    });
  } catch (e) {
    console.error('[messages list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/eddie-coach', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  const rawQ = typeof req.body?.query === 'string' ? req.body.query : '';
  const query = rawQ.trim();
  if (!query) {
    return res.status(400).json({ ok: false, error: 'missing_query' });
  }
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const out = await eddieService.coachEddieInChat({
      chatId,
      requesterUserId: req.circleUserId,
      query,
    });
    res.status(200).json({ ok: true, text: out.text });
  } catch (e) {
    console.error('[eddie-coach]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/messages', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  const body = req.body || {};
  const type = body.type;
  if (type !== 'text' && type !== 'voice' && type !== 'image' && type !== 'video') {
    return res.status(400).json({ ok: false, error: 'invalid_type' });
  }

  if ((type === 'voice' && body.mediaUrl) || type === 'image' || type === 'video') {
    if (!validateMediaUrls({ ...body, type })) {
      return res.status(400).json({ ok: false, error: 'invalid_media_url' });
    }
  }

  try {
    const invokeAgent = type === 'text' && eddieService.isAgentCommand(body.text);
    const message = await messageService.createMessage({
      chatId,
      senderId: req.circleUserId,
      body,
    });
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'chat_message_sent',
      payload: { chatId, type },
    });
    if (message?.id) {
      await messageService.emitReceiveMessageToChatSockets(io, chatId, message.id);
      void pushService.notifyNewChatMessage(io, chatId, message.id).catch((e) =>
        console.warn('[push notify]', e instanceof Error ? e.message : e)
      );
    }
    if (invokeAgent) {
      try {
        const eddieReply = await eddieService.buildAndCreateReply({
          chatId,
          requesterUserId: req.circleUserId,
          commandText: typeof body.text === 'string' ? body.text : '',
          replyToMessageId: message?.id,
        });
        if (eddieReply) {
          await messageService.emitReceiveMessageToChatSockets(io, chatId, eddieReply.id);
          void pushService.notifyNewChatMessage(io, chatId, eddieReply.id).catch((e) =>
            console.warn('[push notify eddie]', e instanceof Error ? e.message : e)
          );
        }
      } catch (eddieError) {
        console.error('[eddie]', eddieError);
      }
    }
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    if (e.code === 'BLOCKED') {
      return res.status(403).json({ ok: false, error: 'blocked' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[message create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/polls', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  const body = req.body || {};
  try {
    const message = await messageService.createPollMessage({
      chatId,
      creatorId: req.circleUserId,
      question: body.question,
      options: body.options,
    });
    io.to(`chat:${chatId}`).emit('receive_message', message);
    if (message?.id) {
      void pushService.notifyNewChatMessage(io, chatId, message.id).catch((e) =>
        console.warn('[push notify poll]', e instanceof Error ? e.message : e)
      );
    }
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'BLOCKED') return res.status(403).json({ ok: false, error: 'blocked' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[poll create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/polls/:pollId/vote', requireAuth(), async (req, res) => {
  const { chatId, pollId } = req.params;
  const body = req.body || {};
  try {
    const message = await messageService.votePoll({
      chatId,
      pollId,
      userId: req.circleUserId,
      optionId: body.optionId,
    });
    io.to(`chat:${chatId}`).emit('receive_message', message);
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'POLL_CLOSED') return res.status(409).json({ ok: false, error: 'poll_closed' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[poll vote]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/messages/:messageId/ghost-public', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  const body = req.body || {};
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const message = await messageService.setGhostMessagePublic({
      chatId,
      messageId,
      userId: req.circleUserId,
      ghostPublic: Boolean(body.ghostPublic),
    });
    await messageService.emitReceiveMessageToChatSockets(io, chatId, messageId);
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[ghost-public]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/chats/:chatId/messages/:messageId/voice-transcript', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  const body = req.body || {};
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const message = await messageService.updateVoiceMessageTranscript({
      chatId,
      messageId,
      userId: req.circleUserId,
      voiceTranscript: typeof body.voiceTranscript === 'string' ? body.voiceTranscript : '',
    });
    await messageService.emitReceiveMessageToChatSockets(io, chatId, messageId);
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[voice-transcript]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/chats/:chatId/messages/:messageId', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    const message = await messageService.deleteMessageForEveryone({
      chatId,
      messageId,
      userId: req.circleUserId,
    });
    io.to(`chat:${chatId}`).emit('message_deleted', { messageId, message });
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'DELETE_EXPIRED') {
      return res.status(400).json({ ok: false, error: 'delete_expired' });
    }
    console.error('[message delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/chats/:chatId/my-storage-summary', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    const summary = await messageService.summarizeUserStorageInChat({
      userId: req.circleUserId,
      chatId,
    });
    return res.status(200).json({ ok: true, ...summary });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[chat storage summary]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/storage/media', requireAuth(), async (req, res) => {
  try {
    const raw = String(req.query.kind || 'image').toLowerCase();
    const kind =
      raw === 'video' || raw === 'voice' || raw === 'sticker' ? raw : 'image';
    const limit = Number(req.query.limit) || 100;
    const items = await messageService.listUserSentMedia({
      userId: req.circleUserId,
      kind,
      limit,
    });
    return res.status(200).json({ ok: true, items, retentionDays: 60 });
  } catch (e) {
    console.error('[storage media list]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/storage/media/:messageId', requireAuth(), async (req, res) => {
  try {
    await messageService.permanentlyDeleteUserMedia({
      userId: req.circleUserId,
      messageId: req.params.messageId,
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[storage media delete]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/storage/media/bulk-delete', requireAuth(), async (req, res) => {
  try {
    const raw = req.body && Array.isArray(req.body.messageIds) ? req.body.messageIds : [];
    const messageIds = raw.map((x) => String(x || '').trim()).filter(Boolean);
    if (!messageIds.length) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await messageService.bulkPermanentlyDeleteUserMedia({
      userId: req.circleUserId,
      messageIds,
    });
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[storage media bulk delete]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/ai-companion/gemini', requireAuth(), async (req, res) => {
  const rl = hit(`ai-companion-gemini:${req.circleUserId}`, { windowMs: 60_000, max: 24 });
  if (!rl.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }
  try {
    const body = req.body || {};
    const intentRaw = body.intent;
    const intent = intentRaw === 'support' ? 'support' : 'companion';
    const reply =
      intent === 'support'
        ? await aiSupportAssistantService.supportAssistantRespond(req.circleUserId, {
            history: body.history,
            message: body.message,
            imageMimeType: body.imageMimeType,
            imageBase64: body.imageBase64,
          })
        : await aiCompanionGeminiService.geminiAiCompanionRespond({
            history: body.history,
            message: body.message,
            imageMimeType: body.imageMimeType,
            imageBase64: body.imageBase64,
            intent: 'companion',
          });
    return res.status(200).json({ ok: true, reply });
  } catch (e) {
    if (e && e.code === 'AI_SUPPORT_NOT_CONFIGURED') {
      return res.status(503).json({
        ok: false,
        error: 'ai_support_not_configured',
        reason: e instanceof Error ? e.message : 'not_configured',
      });
    }
    if (e && e.code === 'AI_SUPPORT_PHOTO_DISABLED') {
      return res.status(503).json({
        ok: false,
        error: 'ai_support_photo_disabled',
        reason: e instanceof Error ? e.message : 'photo_disabled',
      });
    }
    if (e && e.code === 'GEMINI_DISABLED') {
      return res.status(503).json({ ok: false, error: 'gemini_not_configured' });
    }
    if (e && e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.warn('[ai-companion/gemini]', e?.message || e);
    return res.status(502).json({
      ok: false,
      error: 'gemini_failed',
      reason: e instanceof Error ? e.message : 'upstream_error',
    });
  }
});

app.post('/api/ai-companion/gemini-stream', requireAuth(), async (req, res) => {
  const rl = hit(`ai-companion-gemini:${req.circleUserId}`, { windowMs: 60_000, max: 24 });
  if (!rl.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
  const sse = (obj) => {
    res.write(`data: ${JSON.stringify(obj)}\n\n`);
  };
  try {
    const body = req.body || {};
    const intentRaw = body.intent;
    const intent = intentRaw === 'support' ? 'support' : 'companion';
    const onDelta = (text) => {
      sse({ ok: true, reply: text, done: false });
    };
    const full =
      intent === 'support'
        ? await aiSupportAssistantService.supportAssistantRespondStream(req.circleUserId, body, onDelta)
        : await aiCompanionGeminiService.geminiAiCompanionRespondStream(
            {
              history: body.history,
              message: body.message,
              imageMimeType: body.imageMimeType,
              imageBase64: body.imageBase64,
              intent: 'companion',
            },
            onDelta,
            {}
          );
    sse({ ok: true, reply: full, done: true });
    res.end();
  } catch (e) {
    if (e && e.code === 'AI_SUPPORT_NOT_CONFIGURED') {
      sse({
        ok: false,
        error: 'ai_support_not_configured',
        reason: e instanceof Error ? e.message : 'not_configured',
        done: true,
      });
      res.end();
      return;
    }
    if (e && e.code === 'AI_SUPPORT_PHOTO_DISABLED') {
      sse({
        ok: false,
        error: 'ai_support_photo_disabled',
        reason: e instanceof Error ? e.message : 'photo_disabled',
        done: true,
      });
      res.end();
      return;
    }
    if (e && e.code === 'GEMINI_DISABLED') {
      sse({ ok: false, error: 'gemini_not_configured', done: true });
      res.end();
      return;
    }
    if (e && e.code === 'BAD_REQUEST') {
      sse({ ok: false, error: 'bad_request', done: true });
      res.end();
      return;
    }
    console.warn('[ai-companion/gemini-stream]', e?.message || e);
    sse({
      ok: false,
      error: 'gemini_failed',
      reason: e instanceof Error ? e.message : 'upstream_error',
      done: true,
    });
    res.end();
  }
});

/** AI Support composer: polish on-device STT and/or transcribe short voice via Gemini. */
app.post('/api/ai-support/voice-composer', requireAuth(), async (req, res) => {
  const rl = hit(`ai-support-voice-composer:${req.circleUserId}`, { windowMs: 60_000, max: 24 });
  if (!rl.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }
  try {
    const body = req.body || {};
    const transcript = typeof body.transcript === 'string' ? body.transcript : '';
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    const audioMimeType = typeof body.audioMimeType === 'string' ? body.audioMimeType : '';
    const text = await aiCompanionGeminiService.geminiSupportVoiceComposerPolish({
      transcript,
      audioBase64,
      audioMimeType,
    });
    return res.status(200).json({ ok: true, text });
  } catch (e) {
    if (e && e.code === 'GEMINI_DISABLED') {
      return res.status(503).json({ ok: false, error: 'gemini_not_configured' });
    }
    if (e && e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.warn('[ai-support/voice-composer]', e?.message || e);
    return res.status(502).json({
      ok: false,
      error: 'gemini_failed',
      reason: e instanceof Error ? e.message : 'upstream_error',
    });
  }
});

app.post('/api/translate', requireAuth(), async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text : '';
  const targetLang = typeof body.targetLang === 'string' ? body.targetLang : '';
  try {
    const out = await translateService.translateText({ text, targetLang });
    res.status(200).json({
      ok: true,
      translatedText: out.translatedText,
      detectedSourceLanguage: out.detectedSourceLanguage,
    });
  } catch (e) {
    if (e.code === 'TRANSLATE_DISABLED') {
      return res.status(503).json({ ok: false, error: 'translate_not_configured' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'TRANSLATE_BAD_KEY') {
      console.error('[translate] DeepSeek rejected API key (fix DEEPSEEK_API_KEY on Fly)');
      return res.status(502).json({ ok: false, error: 'translate_bad_key' });
    }
    console.error('[translate]', e);
    res.status(502).json({
      ok: false,
      error: 'translate_failed',
      reason: e instanceof Error ? e.message : 'upstream_error',
    });
  }
});

app.get('/api/translation/preferences', requireAuth(), async (req, res) => {
  try {
    const row = await one(
      'SELECT translation_lang, auto_translate_enabled FROM users WHERE id = ? LIMIT 1',
      [req.circleUserId]
    );
    res.status(200).json({
      ok: true,
      targetLang: row?.translation_lang || 'en',
      autoTranslateEnabled: Number(row?.auto_translate_enabled || 0) === 1,
    });
  } catch (e) {
    console.error('[translation prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/translation/preferences', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const targetLang = String(body.targetLang ?? 'en')
      .trim()
      .replace(/[^a-zA-Z-]/g, '')
      .slice(0, 16);
    const autoTranslateEnabled = Boolean(body.autoTranslateEnabled);
    if (!targetLang) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    await q(
      'UPDATE users SET translation_lang = ?, auto_translate_enabled = ? WHERE id = ?',
      [targetLang, autoTranslateEnabled ? 1 : 0, req.circleUserId]
    );
    res.status(200).json({ ok: true, targetLang, autoTranslateEnabled });
  } catch (e) {
    console.error('[translation prefs put]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/r2/presign', async (req, res) => {
  try {
    await r2.handlePresignRequest(req, res);
  } catch (e) {
    console.error('[r2] presign', e);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'presign_failed' });
    }
  }
});

app.post('/api/r2/voice-upload-url', async (req, res) => {
  req.body = { ...(req.body || {}), kind: 'voice' };
  try {
    await r2.handlePresignRequest(req, res);
  } catch (e) {
    console.error('[r2] voice-upload-url', e);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'Voice presign failed' });
    }
  }
});

app.get('/circles', (_req, res) => {
  res.status(200).json({
    service: 'circle',
    port: PORT,
    role: 'realtime_chat_socket_api',
    r2Presign: r2.isR2Configured(),
    socket: {
      url: `http://localhost:${PORT}`,
      clientEmit: ['identify', 'chat_typing'],
      serverEmit: [
        'receive_message',
        'message_deleted',
        'identified',
        'identify_error',
        'peer_typing',
        'dm_read_state',
      ],
    },
    http: {
      home: '/',
      health: '/health',
      circles: '/circles',
      session: 'POST /api/session',
      authRegister: 'POST /api/auth/register',
      authLogin: 'POST /api/auth/login',
      authRefresh: 'POST /api/auth/refresh',
      authVerifyEmail: 'GET /api/auth/verify-email?token=',
      authResend: 'POST /api/auth/resend-verification (Bearer)',
      circleContext: 'GET /api/circles/:circleId/context',
      circleJoin: 'POST /api/circles/:circleId/join',
      circleLeave: 'POST /api/circles/:circleId/leave',
      dmList: 'GET /api/dm',
      dmOpen: 'POST /api/dm/open { peerUserId }',
      userLookupByCircleId: 'GET /api/users/lookup-by-circle-id?circleId=BG#########',
      userDiscover: 'GET /api/users/discover?search=&limit=30',
      userPublicProfile: 'GET /api/users/:targetUserId/profile',
      userProfileFollows: 'GET /api/users/:targetUserId/follows?mode=following|followers',
      userBlock: 'POST /api/users/:targetUserId/block',
      userUnblock: 'DELETE /api/users/:targetUserId/block',
      meBlockedUsers: 'GET /api/me/blocked-users',
      accountTrust: 'GET /api/me/account-trust',
      accountTrustRefresh: 'POST /api/me/account-trust/refresh',
      privateChatByCircleId: 'POST /api/private-chats/by-circle-id { circleId }',
      markRead: 'POST /api/chats/:chatId/mark-read',
      chatMyStorageSummary: 'GET /api/chats/:chatId/my-storage-summary',
      messages: 'GET|POST /api/chats/:chatId/messages',
      patchVoiceTranscript: 'PATCH /api/chats/:chatId/messages/:messageId/voice-transcript { voiceTranscript }',
      deleteMessage: 'DELETE /api/chats/:chatId/messages/:messageId',
      translate: 'POST /api/translate',
      r2Presign: 'POST /api/r2/presign',
      voicePresignLegacy: 'POST /api/r2/voice-upload-url',
    },
    note: 'Expo web: npm run web in client → http://localhost:8005',
    database: 'postgresql (DATABASE_URL / Neon)',
  });
});

function isPublicStatusPageHost(rawHost) {
  const h = String(rawHost || '').toLowerCase();
  if (h === 'status.thecircleplatform.org' || h.startsWith('status.')) return true;
  const listed = String(process.env.CIRCLE_STATUS_PAGE_HOST || '')
    .toLowerCase()
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (listed.includes(h)) return true;
  // Browsers often send Host: 127.0.0.1 even when the user typed localhost.
  if (listed.includes('localhost') && (h === '127.0.0.1' || h === '::1' || h === '[::1]')) return true;
  return false;
}

app.get('/', (req, res) => {
  const rawHost = String(req.get('host') || req.hostname || '').split(':')[0].toLowerCase();
  if (isPublicStatusPageHost(rawHost)) {
    let helpCenterUrl = '';
    const pub = String(getServerEnv().publicAppUrl || '').trim();
    try {
      const h = new URL(pub).hostname.toLowerCase();
      if (h === 'status.thecircleplatform.org' || h.startsWith('status.')) {
        helpCenterUrl = 'https://thecircleplatform.org';
      }
    } catch {
      /* ignore */
    }
    const html = buildPublicStatusPageHtml({
      displayHost: rawHost,
      publicAppUrl: getServerEnv().publicAppUrl,
      helpCenterUrl: helpCenterUrl || undefined,
      r2Configured: r2.isR2Configured(),
    });
    return res.status(200).type('html').send(html);
  }

  res.status(200).type('html').send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Circle Backend Online</title>
<style>
body{font-family:Inter,system-ui,sans-serif;max-width:46rem;margin:2.5rem auto;padding:0 1rem;line-height:1.45;background:#020617;color:#e2e8f0}
.card{background:#0b1220;border:1px solid rgba(148,163,184,.2);border-radius:14px;padding:1rem 1.15rem;margin-bottom:.75rem}
.ok{color:#22c55e;font-weight:700}
code{background:#111827;padding:.1rem .36rem;border-radius:6px}
</style></head><body>
<h1>Circle Backend Online</h1>
<div class="card"><strong>Services</strong><div class="ok">API active</div><div class="ok">Voice Rooms active</div><div class="ok">WebSocket active</div></div>
<div class="card"><strong>Runtime</strong><div>Port: <code>${PORT}</code></div><div>HTTPS enforced: <code>${String(
    getServerEnv().forceHttps ? 'true' : 'false'
  )}</code></div></div>
<div class="card"><strong>Voice test room</strong><div>Use <code>POST /api/voice-rooms/test/ensure</code> (authenticated) to create/join <code>AI Circle Test Room</code>.</div></div>
<div class="card"><strong>Health</strong> <a href="/health">/health</a> · <a href="/circles">/circles</a></div>
<p style="opacity:.75;font-size:.9rem">Status-page layout is shown on <code>status.*</code> hosts (e.g. <code>status.thecircleplatform.org</code>). Set <code>CIRCLE_STATUS_PAGE_HOST=localhost</code> to preview locally.</p>
</body></html>`);
});

/**
 * Expo Metro serves `AppEntry.bundle`; this process is the API only. If someone hits
 * a bundle URL here (wrong port / wrong server), return JSON so DevTools shows a clear hint.
 */
app.use((req, res) => {
  const url = req.originalUrl || req.url || '';
  if (url.includes('AppEntry.bundle')) {
    return res.status(404).json({
      ok: false,
      error: 'js_bundle_wrong_server',
      message:
        'This is the Circle API server, not Expo Metro. Run the app from the client folder (e.g. npm run web) so the JS bundle is served from the Expo port (8005 in this repo). Keep the API on PORT (default 3004).',
      circleApiPort: PORT,
    });
  }
  /** Always JSON for `/api/*` so clients never see `res.json()` failures on HTML 404 pages. */
  if (url.startsWith('/api/')) {
    return res.status(404).json({
      ok: false,
      error: 'not_found',
      message:
        'No handler for this API path. If you are calling a new endpoint (for example Eddie coach), deploy the latest Circle API server.',
    });
  }
  res
    .status(404)
    .type('html')
    .send(
      '<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Not found</title></head><body><h1>Not found</h1><p>Circle API. <a href="/">Home</a></p></body></html>'
    );
});

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => {
      if (isAllowedOrigin(origin)) return cb(null, true);
      return cb(new Error('cors_blocked'));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
  maxHttpBufferSize: 1e6,
});
circleSocketIo = io;
dmP2pCallService.bindSocketIo(() => circleSocketIo);
setupVoiceSignaling(io);

function circleLiveRoom(circleId) {
  return `circle_live:${String(circleId || '').trim()}`;
}

function safePreviewCircleId(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 48) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) return null;
  return s;
}

/** Broadcast discover-tab live stats to everyone watching this circle preview room. */
function emitCircleLiveUpdate(circleIdRaw, extra = {}) {
  const ioRef = circleSocketIo;
  if (!ioRef) return;
  const id = safePreviewCircleId(circleIdRaw);
  if (!id) return;
  const room = circleLiveRoom(id);
  const viewers = ioRef.sockets.adapter.rooms.get(room)?.size ?? 0;
  ioRef.to(room).emit('circle_live_update', {
    circleId: id,
    previewViewers: viewers,
    ts: Date.now(),
    ...extra,
  });
}

io.on('connection', (socket) => {
  console.log(`[circle] client connected: ${socket.id}`);

  socket.on('identify', async (payload) => {
    if (payload == null || typeof payload !== 'object') {
      socket.emit('identify_error', { ok: false, error: 'bad_payload' });
      return;
    }
    const userId = typeof payload.userId === 'string' ? payload.userId.trim() : '';
    const chatId = typeof payload.chatId === 'string' ? payload.chatId.trim() : '';
    if (userId.length < 8 || !chatId) {
      socket.emit('identify_error', { ok: false, error: 'missing_ids' });
      return;
    }
    try {
      if (!(await messageService.isMember(userId, chatId))) {
        socket.emit('identify_error', { ok: false, error: 'not_member' });
        return;
      }
    } catch (e) {
      console.error('[socket identify]', e);
      socket.emit('identify_error', { ok: false, error: 'server_error' });
      return;
    }
    const prev = socket.data.chatId;
    if (prev && prev !== chatId) {
      socket.leave(`chat:${prev}`);
    }
    socket.join(`chat:${chatId}`);
    socket.data.userId = userId;
    socket.data.chatId = chatId;
    socket.emit('identified', { ok: true, chatId });
    console.log(`[circle] ${socket.id} joined chat:${chatId}`);
  });

  socket.on('chat_typing', (payload) => {
    const roomChatId = socket.data.chatId;
    const fromUserId = socket.data.userId;
    if (!roomChatId || !fromUserId) return;
    if (payload == null || typeof payload !== 'object') return;
    const pChat = typeof payload.chatId === 'string' ? payload.chatId.trim() : '';
    if (pChat !== roomChatId) return;
    const typing = Boolean(payload.typing);
    socket.to(`chat:${roomChatId}`).emit('peer_typing', {
      chatId: roomChatId,
      userId: fromUserId,
      typing,
    });
  });

  /**
   * Authenticated streaming AI (support + companion). Same backends as HTTP `/api/ai-companion/gemini-stream`
   * but pushes deltas over the socket so proxies cannot buffer SSE.
   */
  socket.on('circle_ai_stream', async (payload, ack) => {
    const rid = typeof payload?.rid === 'string' ? payload.rid.trim().slice(0, 80) : '';
    const tok = typeof payload?.accessToken === 'string' ? payload.accessToken.trim() : '';
    if (!rid || !tok) {
      ack?.({ ok: false, error: 'bad_request' });
      return;
    }
    let userId = null;
    try {
      userId = authService.verifyAccessToken(tok);
    } catch {
      ack?.({ ok: false, error: 'unauthorized' });
      return;
    }
    const rl = hit(`ai-companion-gemini:${userId}`, { windowMs: 60_000, max: 24 });
    if (!rl.ok) {
      ack?.({ ok: false, error: 'rate_limited' });
      return;
    }
    const intent = payload?.intent === 'support' ? 'support' : 'companion';
    const body = {
      history: payload?.history,
      message: payload?.message,
      imageMimeType: payload?.imageMimeType,
      imageBase64: payload?.imageBase64,
    };
    const imgLen = String(body.imageBase64 || '').length;
    if (imgLen > 900_000) {
      ack?.({ ok: false, error: 'payload_too_large' });
      return;
    }
    ack?.({ ok: true, rid });
    const emitErr = (error, reason = '') => {
      socket.emit('circle_ai_stream_error', { rid, error, reason: String(reason || '').slice(0, 400) });
    };
    try {
      const onDelta = (text) => {
        socket.emit('circle_ai_stream_delta', { rid, reply: text });
      };
      let full = '';
      if (intent === 'support') {
        full = await aiSupportAssistantService.supportAssistantRespondStream(userId, body, onDelta);
      } else {
        full = await aiCompanionGeminiService.geminiAiCompanionRespondStream(
          {
            history: body.history,
            message: body.message,
            imageMimeType: body.imageMimeType,
            imageBase64: body.imageBase64,
            intent: 'companion',
          },
          onDelta,
          {}
        );
      }
      socket.emit('circle_ai_stream_done', { rid, reply: full });
    } catch (e) {
      if (e && e.code === 'AI_SUPPORT_NOT_CONFIGURED') {
        emitErr('ai_support_not_configured', e instanceof Error ? e.message : '');
        return;
      }
      if (e && e.code === 'AI_SUPPORT_PHOTO_DISABLED') {
        emitErr('ai_support_photo_disabled', e instanceof Error ? e.message : '');
        return;
      }
      if (e && e.code === 'GEMINI_DISABLED') {
        emitErr('gemini_not_configured');
        return;
      }
      if (e && e.code === 'BAD_REQUEST') {
        emitErr('bad_request');
        return;
      }
      console.warn('[socket circle_ai_stream]', e?.message || e);
      emitErr('gemini_failed', e instanceof Error ? e.message : 'upstream_error');
    }
  });

  socket.on('identify_app', (payload, ack) => {
    try {
      const tok =
        typeof payload?.accessToken === 'string'
          ? payload.accessToken.trim()
          : typeof payload?.token === 'string'
            ? payload.token.trim()
            : '';
      const uidFromPayload =
        typeof payload?.userId === 'string' ? payload.userId.trim() : '';
      let uid = null;
      if (tok) {
        try {
          uid = authService.verifyAccessToken(tok);
        } catch {
          // Expired/invalid token on web should still allow app-room identity via explicit userId.
          uid = null;
        }
      }
      if (!uid && uidFromPayload.length >= 8) uid = uidFromPayload;
      if (!uid) {
        ack?.({ ok: false, error: 'unauthorized' });
        return;
      }
      const prevApp = socket.data.appUserId;
      if (prevApp && prevApp !== uid) {
        socket.leave(`user:${prevApp}`);
      }
      socket.join(`user:${uid}`);
      socket.data.appUserId = uid;
      ack?.({ ok: true });
    } catch (e) {
      console.error('[socket identify_app]', e);
      ack?.({ ok: false, error: 'server_error' });
    }
  });

  socket.on('disconnect', (reason) => {
    const appUid = socket.data.appUserId;
    if (appUid) socket.leave(`user:${appUid}`);
    console.log(`[circle] client disconnected: ${socket.id} (${reason})`);
  });

  /** Discover / Explore: unauthenticated live viewer counts + member pulses (join/leave). */
  socket.on('circle_preview_subscribe', (payload) => {
    try {
      const raw =
        payload && typeof payload === 'object' && Array.isArray(payload.circleIds) ? payload.circleIds : [];
      const prev = socket.data.previewCircleIds;
      if (Array.isArray(prev)) {
        for (const id of prev) {
          const k = safePreviewCircleId(id);
          if (k) socket.leave(circleLiveRoom(k));
        }
      }
      const next = [];
      for (const x of raw) {
        if (next.length >= 48) break;
        const k = safePreviewCircleId(typeof x === 'string' ? x : '');
        if (k && !next.includes(k)) next.push(k);
      }
      socket.data.previewCircleIds = next;
      for (const k of next) {
        socket.join(circleLiveRoom(k));
      }
      for (const k of next) {
        emitCircleLiveUpdate(k);
      }
    } catch (e) {
      console.error('[socket circle_preview_subscribe]', e);
    }
  });

  socket.on('disconnecting', () => {
    try {
      const rooms = socket.rooms ? [...socket.rooms] : [];
      const touched = new Set();
      for (const r of rooms) {
        if (typeof r !== 'string' || !r.startsWith('circle_live:')) continue;
        touched.add(r.slice('circle_live:'.length));
      }
      for (const id of touched) {
        setImmediate(() => emitCircleLiveUpdate(id));
      }
    } catch {
      /* */
    }
  });

  socket.on('drops_upload_progress', (payload) => {
    try {
      const appUid = socket.data.appUserId;
      if (!appUid) return;
      if (!payload || typeof payload !== 'object') return;
      const p = {
        label: typeof payload.label === 'string' ? payload.label.slice(0, 80) : '',
        phase:
          payload.phase === 'preparing' ||
          payload.phase === 'uploading' ||
          payload.phase === 'processing' ||
          payload.phase === 'done' ||
          payload.phase === 'error'
            ? payload.phase
            : 'uploading',
        percentage: Number.isFinite(Number(payload.percentage)) ? Math.max(0, Math.min(100, Number(payload.percentage))) : 0,
        loadedBytes: Number.isFinite(Number(payload.loadedBytes)) ? Math.max(0, Number(payload.loadedBytes)) : 0,
        totalBytes: Number.isFinite(Number(payload.totalBytes)) ? Math.max(0, Number(payload.totalBytes)) : 0,
        etaSec:
          payload.etaSec == null || Number.isNaN(Number(payload.etaSec))
            ? null
            : Math.max(0, Math.round(Number(payload.etaSec))),
        message: typeof payload.message === 'string' ? payload.message.slice(0, 120) : '',
      };
      io.to(`user:${appUid}`).emit('drops_upload_progress', p);
    } catch (e) {
      console.error('[socket drops_upload_progress]', e);
    }
  });
});

function dbHostHint() {
  try {
    const u = new URL(getServerEnv().databaseUrl || 'postgresql://localhost');
    return u.hostname || 'configured';
  } catch {
    return 'configured';
  }
}

initDb()
  .then(() => circleSpaceService.seedCircles())
  .then(() => feedService.seedFeedPosts())
  .then(() => dropsService.seedDropsPosts())
  .then(async () => {
    try {
      const out = await messageService.cleanupExpiredMessages({
        retentionMs: messageService.MESSAGE_RETENTION_MS,
      });
      console.log(
        `[retention] startup cleanup complete: messages=${out.deletedMessages}, media=${out.deletedMediaObjects}`
      );
    } catch (e) {
      console.error('[retention] startup cleanup failed', e);
    }
  })
  .then(() => {
    const intervalMs = 6 * 60 * 60 * 1000;
    setInterval(() => {
      messageService
        .cleanupExpiredMessages({ retentionMs: messageService.MESSAGE_RETENTION_MS })
        .then((out) => {
          if (out.deletedMessages > 0 || out.deletedMediaObjects > 0) {
            console.log(
              `[retention] cleanup: messages=${out.deletedMessages}, media=${out.deletedMediaObjects}`
            );
          }
        })
        .catch((e) => {
          console.error('[retention] scheduled cleanup failed', e);
        });
    }, intervalMs).unref();

    const dmPurgeMs = 15 * 60 * 1000;
    setInterval(() => {
      dmPrefsService
        .runPurgeAllPrivateDmChats()
        .then((out) => {
          if (out.deletedMessages > 0) {
            console.log(`[dm_autodelete] purged messages=${out.deletedMessages} (chats=${out.chats})`);
          }
        })
        .catch((e) => {
          console.error('[dm_autodelete] scheduled purge failed', e);
        });
    }, dmPurgeMs).unref();

    server.listen(PORT, '0.0.0.0', () => {
      console.log(`[circle] server listening on http://0.0.0.0:${PORT}`);
      console.log(`[circle] R2 presign: ${r2.isR2Configured() ? 'on' : 'off'}`);
      console.log(`[circle] PostgreSQL: ${dbHostHint()}`);
    });
  })
  .catch((err) => {
    console.error('[circle] database init failed', err);
    process.exit(1);
  });
