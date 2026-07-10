const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { assertServerEnv, getServerEnv } = require('./envConfig');
assertServerEnv();

const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const { initDb, one, q, many } = require('./db');
const circleSpaceService = require('./circleSpaceService');
const messageService = require('./messageService');
const { requireAuth, requireAdmin } = require('./authMiddleware');
const authService = require('./authService');
const { createAuthRouter } = require('./routes/auth.routes');
const { createChatsRouter } = require('./routes/chats.routes');
const { createAdminRouter } = require('./admin/admin.routes');
const { createStudioRouter } = require('./studio/studio.routes');
const translateService = require('./translateService');
const voiceTranscriptionService = require('./voiceTranscriptionService');
const voiceRoomClipService = require('./voiceRoomClipService');
const eddieService = require('./eddieService');
const proxyTokens = require('./r2ProxyTokens');
const r2 = require('./r2Presign');
r2.warnPublicBaseIfMisconfigured();
const feedService = require('./feedService');
const dropsService = require('./dropsService');
const notificationService = require('./notificationService');
const pushService = require('./pushService');
const moderationService = require('./moderationService');
const ghostModerationService = require('./ghostModerationService');
const dmPrefsService = require('./dmPrefsService');
const analyticsService = require('./analyticsService');
const { setupVoiceSignaling, emitVoiceHostModeration } = require('./voiceSignalingService');
const dmP2pCallService = require('./dmP2pCallService');
const userCallPrefsService = require('./userCallPrefsService');
const callHistoryService = require('./callHistoryService');
const webPushService = require('./webPushService');
const aiCompanionGeminiService = require('./aiCompanionGeminiService');
const aiSupportAssistantService = require('./aiSupportAssistantService');
const { hit, clientKey } = require('./rateLimit');
const ghostSecurity = require('../ghost-security');
const adminService = require('./adminService');
const licenseService = require('./licenseService');
const userGroupService = require('./userGroupService');
const privateCircleService = require('./privateCircleService');
const privateCircleNotify = require('./privateCircleNotify');
const creatorStudioService = require('./creatorStudioService');
const { buildPublicStatusPageHtml, resolveStatusMascot } = require('./publicStatusPage');
const { resolveWebTeamMembers, sanitizeStoredTeamMembersIfNeeded } = require('./circleCrewDefaults');
const { logExploreHit, sendExploreJson, sendExploreError } = require('./exploreApi');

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
    // Native desktop shell (WebView2) serves the bundle at https://circle.local/
    if (host === 'circle.local') return true;
    // Circle Admin desktop shells (CircleAdmin.exe / CircleAdminSecure.exe).
    if (host === 'circle-admin.local' || host === 'circle-admin-secure.local') return true;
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
const brandAssetsDir = path.join(__dirname, '..', 'brand');
const statusPublicDir = path.join(__dirname, 'status-public');
app.use('/status-assets', express.static(brandAssetsDir, { maxAge: '1h', fallthrough: true }));
app.use('/status-assets', express.static(statusPublicDir, { maxAge: '1h', fallthrough: true }));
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

if (ghostSecurity.isEnabled()) {
  app.use(ghostSecurity.createProbeGuard());
  app.use(ghostSecurity.createHoneypotRouter());
}

app.use('/api/auth', createAuthRouter());
app.use('/api', createChatsRouter({ getCircleSocketIo: () => circleSocketIo }));
app.use(
  '/api/admin',
  ghostSecurity.createAdminShield(),
  requireAuth(),
  requireAdmin(),
  createAdminRouter()
);
app.use('/api/studio', createStudioRouter());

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

const { mountDomainRoutes } = require('./routes');

mountDomainRoutes(app, {
  PORT,
  getCircleSocketIo: () => circleSocketIo,
  emitProfileCircleStatsUpdate,
  readPublicHomepageConfig,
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

const circleSocketIoRef = { current: null };
const { setupCircleSocket } = require('./socket/circleSocket');
setupCircleSocket(server, {
  isAllowedOrigin,
  getCircleSocketIoRef: () => circleSocketIoRef,
});
circleSocketIo = circleSocketIoRef.current;

/* Socket.IO: server/socket/circleSocket.js */

function dbHostHint() {
  try {
    const u = new URL(getServerEnv().databaseUrl || 'postgresql://localhost');
    return u.hostname || 'configured';
  } catch {
    return 'configured';
  }
}

const isStudioSandbox = String(process.env.STUDIO_SANDBOX || '') === '1';

initDb()
  .then(() => {
    if (isStudioSandbox) {
      console.log('[circle] Studio sandbox — skipping production seed jobs');
      return null;
    }
    return circleSpaceService.seedCircles();
  })
  .then(() => (isStudioSandbox ? null : feedService.seedFeedPosts()))
  .then(() => (isStudioSandbox ? null : dropsService.seedDropsPosts()))
  .then(async () => {
    if (isStudioSandbox) return null;
    try {
      await sanitizeStoredTeamMembersIfNeeded();
    } catch (e) {
      console.warn('[crew] startup sanitize skipped', e instanceof Error ? e.message : e);
    }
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
    if (!isStudioSandbox) {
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

      const eventReminderMs = 5 * 60 * 1000;
      setInterval(() => {
        const now = Date.now();
        const windowEnd = now + 10 * 60 * 1000;
        void (async () => {
          try {
            const rows = await many(
              `SELECT id, title, host_user_id, scheduled_at, invite_token
                 FROM voice_rooms
                WHERE ended_at IS NULL
                  AND scheduled_at IS NOT NULL
                  AND scheduled_at > ?
                  AND scheduled_at <= ?`,
              [now, windowEnd]
            );
            for (const row of rows) {
              await webPushService.sendWebPushToUser(String(row.host_user_id), {
                title: 'Room starting soon',
                body: String(row.title || 'Your scheduled room'),
                category: 'circle',
                inviteToken: row.invite_token,
              });
            }
          } catch (e) {
            console.warn('[voice] event reminders', e);
          }
        })();
      }, eventReminderMs).unref();
    }

    app.use((err, req, res, _next) => {
      console.error('[express]', req.method, req.originalUrl, err);
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: 'server_error', users: [], circles: [] });
      }
    });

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
