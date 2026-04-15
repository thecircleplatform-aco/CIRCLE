const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { initDb, one, q } = require('./db');
const circleSpaceService = require('./circleSpaceService');
const messageService = require('./messageService');
const { requireAuth, requireAdmin } = require('./authMiddleware');
const { createAuthRouter } = require('./authRoutes');
const { createAdminRouter } = require('./adminRoutes');
const translateService = require('./translateService');
const eddieService = require('./eddieService');
const proxyTokens = require('./r2ProxyTokens');
const r2 = require('./r2Presign');
const feedService = require('./feedService');
const dropsService = require('./dropsService');
const notificationService = require('./notificationService');
const moderationService = require('./moderationService');
const analyticsService = require('./analyticsService');
const { setupVoiceSignaling } = require('./voiceSignalingService');
const { hit, clientKey } = require('./rateLimit');

const PORT = Number(process.env.PORT) || 3004;
const ALLOWED_ORIGINS = String(process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.length === 0) return true;
  return ALLOWED_ORIGINS.includes(origin);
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
  const forceHttps = String(process.env.FORCE_HTTPS || '').toLowerCase() === 'true';
  if (!forceHttps) return next();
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
      return res.status(404).json({ ok: false, error: 'invalid_or_expired_token' });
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

app.use(express.json({ limit: '2mb' }));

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
  const raw = process.env.PUBLIC_HOMEPAGE_CONFIG_JSON;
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

function validateMediaUrls(body) {
  const host = r2.parseAllowedPublicHost();
  if (body.type === 'image' || body.type === 'video') {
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
    const room = await circleSpaceService.startVoiceRoom(req.circleUserId, circleId);
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[voice rooms start]', e);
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
    const mode = modeRaw === 'latest' || modeRaw === 'following' ? modeRaw : 'for_you';
    const limit = Number(req.query.limit) || 20;
    const topic = typeof req.query.topic === 'string' ? req.query.topic : null;
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const out = await dropsService.listDropsFeed({
      userId: req.circleUserId,
      mode,
      limit,
      topic,
      cursor,
    });
    res.status(200).json({ ok: true, mode, ...out });
  } catch (e) {
    console.error('[drops feed]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const postId = await dropsService.createDrop({
      userId: req.circleUserId,
      text: body.text,
      imageUrl: body.imageUrl,
      videoUrl: body.videoUrl,
      circleId: body.circleId,
      visibility: body.visibility,
      languageCode: body.languageCode,
    });
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'drop_created',
      payload: { postId },
    });
    res.status(200).json({ ok: true, postId });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/:postId/like', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.toggleLike({ userId: req.circleUserId, postId: req.params.postId });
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

app.post('/api/drops/:postId/reply', requireAuth(), async (req, res) => {
  try {
    const out = await dropsService.addReply({
      userId: req.circleUserId,
      postId: req.params.postId,
      body: req.body?.body,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops reply]', e);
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
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[drops follow]', e);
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

app.post('/api/moderation/reports', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const reportId = await moderationService.createReport({
      reporterUserId: req.circleUserId,
      targetType: body.targetType,
      targetId: body.targetId,
      reason: body.reason,
      details: body.details,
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

app.post('/api/circles/:circleId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinCircle(req.circleUserId, req.params.circleId);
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
    const out = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    console.error('[dm open]', e);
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
    const users = await circleSpaceService.listDiscoverableUsersForDm(req.circleUserId, {
      limit,
      search,
    });
    res.status(200).json({ ok: true, users });
  } catch (e) {
    console.error('[users discover]', e);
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
    const ok = await messageService.markChatRead(req.circleUserId, chatId);
    if (!ok) {
      return res.status(403).json({ ok: false, error: 'not_member' });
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
    const messages = await messageService.listMessages(chatId, { limit, before });
    res.status(200).json({ ok: true, messages });
  } catch (e) {
    console.error('[messages list]', e);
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
    io.to(`chat:${chatId}`).emit('receive_message', message);
    if (invokeAgent) {
      try {
        const eddieReply = await eddieService.buildAndCreateReply({
          chatId,
          requesterUserId: req.circleUserId,
          commandText: typeof body.text === 'string' ? body.text : '',
          replyToMessageId: message?.id,
        });
        if (eddieReply) {
          io.to(`chat:${chatId}`).emit('receive_message', eddieReply);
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
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'not_member' });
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

app.get('/api/storage/media', requireAuth(), async (req, res) => {
  try {
    const kind = req.query.kind === 'video' ? 'video' : 'image';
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
      clientEmit: ['identify'],
      serverEmit: ['receive_message', 'message_deleted', 'identified', 'identify_error'],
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
      privateChatByCircleId: 'POST /api/private-chats/by-circle-id { circleId }',
      markRead: 'POST /api/chats/:chatId/mark-read',
      messages: 'GET|POST /api/chats/:chatId/messages',
      deleteMessage: 'DELETE /api/chats/:chatId/messages/:messageId',
      translate: 'POST /api/translate',
      r2Presign: 'POST /api/r2/presign',
      voicePresignLegacy: 'POST /api/r2/voice-upload-url',
    },
    note: 'Expo web: npm run web in client → http://localhost:8003',
    database: 'postgresql (DATABASE_URL / Neon)',
  });
});

app.get('/', (_req, res) => {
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
    process.env.FORCE_HTTPS || 'false'
  )}</code></div></div>
<div class="card"><strong>Voice test room</strong><div>Use <code>POST /api/voice-rooms/test/ensure</code> (authenticated) to create/join <code>AI Circle Test Room</code>.</div></div>
<div class="card"><strong>Health</strong> <a href="/health">/health</a> · <a href="/circles">/circles</a></div>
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
        'This is the Circle API server, not Expo Metro. Run the app from the client folder (e.g. npm run web) so the JS bundle is served from the Expo port (8003 in this repo). Keep the API on PORT (default 3004).',
      circleApiPort: PORT,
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
setupVoiceSignaling(io);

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

  socket.on('disconnect', (reason) => {
    console.log(`[circle] client disconnected: ${socket.id} (${reason})`);
  });
});

function dbHostHint() {
  try {
    const u = new URL(process.env.DATABASE_URL || '');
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
    server.listen(PORT, () => {
      console.log(`[circle] server listening on http://localhost:${PORT}`);
      console.log(`[circle] R2 presign: ${r2.isR2Configured() ? 'on' : 'off'}`);
      console.log(`[circle] PostgreSQL: ${dbHostHint()}`);
    });
  })
  .catch((err) => {
    console.error('[circle] database init failed', err);
    process.exit(1);
  });
