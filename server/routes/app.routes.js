const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit } = require('../rateLimit');
const { STUDIO_AI_LIMIT, studioAiKey } = require('../studio/studioAiLimits');
const { one, many, q } = require('../db');
const adminService = require('../adminService');
const authService = require('../authService');
const analyticsService = require('../analyticsService');
const circleSpaceService = require('../circleSpaceService');
const messageService = require('../messageService');
const feedService = require('../feedService');
const dropsService = require('../dropsService');
const notificationService = require('../notificationService');
const pushService = require('../pushService');
const moderationService = require('../moderationService');
const ghostModerationService = require('../ghostModerationService');
const dmPrefsService = require('../dmPrefsService');
const voiceTranscriptionService = require('../voiceTranscriptionService');
const eddieService = require('../eddieService');
const translateService = require('../translateService');
const aiCompanionGeminiService = require('../aiCompanionGeminiService');
const aiSupportAssistantService = require('../aiSupportAssistantService');
const aiAssistantService = require('../aiAssistantService');
const userGroupService = require('../userGroupService');
const privateCircleService = require('../privateCircleService');
const privateCircleNotify = require('../privateCircleNotify');
const proxyTokens = require('../r2ProxyTokens');
const r2 = require('../r2Presign');
const { buildPublicStatusPageHtml, resolveStatusMascot } = require('../publicStatusPage');
const { logExploreHit, sendExploreJson, sendExploreError } = require('../exploreApi');
const { userHasFeature } = require('../billing/entitlements');
const { validateMediaUrls } = require('./routeHelpers');

async function userHasAiCompanionEntitlement(userId) {
  if (String(process.env.STUDIO_SANDBOX || '') === '1') return true;
  return userHasFeature(userId, 'feat-ai-eddie');
}

function augmentCompanionBodyForStudio(req, body) {
  if (String(req.headers['x-circle-studio'] || '') !== '1') return body;
  if (body.intent === 'support') return body;
  return { ...body, intent: 'studio', studio: true };
}

function mountAppRoutes(app, deps) {
  const { PORT, getCircleSocketIo, emitProfileCircleStatsUpdate, readPublicHomepageConfig } = deps;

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

app.post('/api/push/web-subscription', requireAuth(), async (req, res) => {
  try {
    const sub = req.body?.subscription;
    const out = await webPushService.upsertWebSubscription(req.circleUserId, sub);
    if (!out.ok) return res.status(400).json({ ok: false, error: out.error || 'invalid_subscription' });
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[push web-subscription]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/push/web-subscription', requireAuth(), async (req, res) => {
  try {
    const endpoint = req.body?.endpoint;
    await webPushService.removeWebSubscription(req.circleUserId, endpoint);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[push web-subscription delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/push/web-notify', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.body?.userId || req.circleUserId).trim();
    const payload = req.body?.payload || {};
    const out = await webPushService.sendWebPushToUser(targetUserId, payload);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[push web-notify]', e);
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
    if (e.code === 'ALREADY_EXISTS') return res.status(409).json({ ok: false, error: 'already_exists' });
    console.error('[circle review create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/circles/:circleId/reviews/:reviewId', requireAuth(), async (req, res) => {
  try {
    const reviewId = String(req.params.reviewId || '').trim();
    if (!reviewId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.updateCircleReviewByAuthor(
      req.circleUserId,
      req.params.circleId,
      reviewId,
      req.body || {}
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[circle review patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/circles/:circleId/reviews/:reviewId', requireAuth(), async (req, res) => {
  try {
    const reviewId = String(req.params.reviewId || '').trim();
    if (!reviewId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.deleteCircleReview(
      req.circleUserId,
      req.params.circleId,
      reviewId
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[circle review delete]', e);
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
    if (canon && getCircleSocketIo()) {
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
    if (canon && getCircleSocketIo()) {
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
  const label = 'users_discover';
  logExploreHit(label, req);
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
    sendExploreJson(res, label, { ok: true, users: Array.isArray(users) ? users : [] });
  } catch (e) {
    sendExploreError(res, label, e);
  }
});

app.post('/api/users/:peerUserId/wave', requireAuth(), async (req, res) => {
  try {
    const peerUserId = String(req.params.peerUserId || '').trim();
    if (!peerUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.waveDiscoverUserDm(req.circleUserId, peerUserId);
    res.status(200).json({ ok: true, ...out, messageSent: true });
  } catch (e) {
    if (e.code === 'WAVE_RATE_LIMIT') {
      return res.status(429).json({
        ok: false,
        error: 'wave_rate_limit',
        chatId: e.chatId || null,
        peerUserId: e.peerUserId || String(req.params.peerUserId || '').trim(),
        rateLimited: true,
      });
    }
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED' || e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[users wave]', e);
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

app.patch('/api/users/:targetUserId/reviews/:reviewId', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    const reviewId = String(req.params.reviewId || '').trim();
    if (!targetUserId || !reviewId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.updateUserProfileReviewByAuthor(
      req.circleUserId,
      targetUserId,
      reviewId,
      req.body || {}
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[user profile review patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/users/:targetUserId/reviews/:reviewId', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    const reviewId = String(req.params.reviewId || '').trim();
    if (!targetUserId || !reviewId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.deleteUserProfileReview(req.circleUserId, targetUserId, reviewId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[user profile review delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/* Personal Notes — owner-authored profile moments */
const notesService = require('../notesService');

function notesErr(res, e) {
  const code = e?.code || 'SERVER_ERROR';
  const map = {
    NOT_FOUND: 404,
    FORBIDDEN: 403,
    BAD_REQUEST: 400,
    BODY_REQUIRED: 400,
    BODY_TOO_LONG: 400,
    COMMENTS_DISABLED: 403,
  };
  const status = map[code] || 500;
  const errKey = String(code).toLowerCase();
  return res.status(status).json({ ok: false, error: errKey });
}

app.get('/api/users/:targetUserId/notes', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await notesService.listProfileNotes(req.circleUserId, targetUserId, {
      limit: req.query.limit,
      offset: req.query.offset,
      includeArchived: req.query.includeArchived === '1' || req.query.includeArchived === 'true',
      privacy: req.query.privacy,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[user notes list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/users/:targetUserId/notes/stats', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const stats = await notesService.profileNotesStats(targetUserId, req.circleUserId);
    res.status(200).json({ ok: true, stats });
  } catch (e) {
    console.error('[user notes stats]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/notes/feed/friends', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.listFriendsNotesFeed(req.circleUserId, {
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[friends notes feed]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/me/notes/saved', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.listSavedNotes(req.circleUserId, {
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[saved notes]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/notes/:noteId', requireAuth(), async (req, res) => {
  try {
    const note = await notesService.getNoteById(req.circleUserId, String(req.params.noteId || '').trim());
    res.status(200).json({ ok: true, note });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[note get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/users/:targetUserId/notes', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String(req.params.targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    if (targetUserId !== req.circleUserId) {
      return res.status(403).json({ ok: false, error: 'only_owner_can_post' });
    }
    const out = await notesService.createNote(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[user note create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/notes/:noteId', requireAuth(), async (req, res) => {
  try {
    const noteId = String(req.params.noteId || '').trim();
    const body = req.body || {};
    const out = await notesService.updateNote(req.circleUserId, noteId, {
      isPinned: body.isPinned,
      isArchived: body.isArchived,
      privacy: body.privacy,
      commentsEnabled: body.commentsEnabled,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[note patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/notes/:noteId', requireAuth(), async (req, res) => {
  try {
    await notesService.deleteNote(req.circleUserId, String(req.params.noteId || '').trim());
    res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[user note delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/notes/:noteId/reactions', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.toggleReaction(
      req.circleUserId,
      String(req.params.noteId || '').trim(),
      req.body?.emoji
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[note reaction]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/notes/:noteId/save', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.toggleSave(req.circleUserId, String(req.params.noteId || '').trim());
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[note save]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/notes/:noteId/comments', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.listComments(req.circleUserId, String(req.params.noteId || '').trim(), {
      limit: req.query.limit,
      offset: req.query.offset,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code) return notesErr(res, e);
    console.error('[note comments list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/notes/:noteId/comments', requireAuth(), async (req, res) => {
  try {
    const out = await notesService.createComment(
      req.circleUserId,
      String(req.params.noteId || '').trim(),
      req.body || {}
    );
    if (out.targetUserId && out.targetUserId !== req.circleUserId) {
      await notificationService.createNotification({
        userId: out.targetUserId,
        kind: 'note_comment',
        title: 'New comment on your note',
        body: String(req.body?.body || '').slice(0, 80),
        actorUserId: req.circleUserId,
      });
    }
    res.status(200).json({ ok: true, commentId: out.commentId });
  } catch (e) {
    if (e.code) return notesErr(res, e);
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

/** Private Circles — mini communities (Telegram/Discord-style groups). */
app.get('/api/private-circles', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 40;
    const circles = await privateCircleService.listPrivateCirclesForUser(req.circleUserId, { limit });
    res.status(200).json({ ok: true, circles });
  } catch (e) {
    console.error('[private-circles list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/discover', requireAuth(), async (req, res) => {
  const label = 'private_circles_discover';
  logExploreHit(label, req);
  try {
    const circles = await privateCircleService.discoverPublicCircles(req.circleUserId, {
      limit: Number(req.query.limit) || 24,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      language: typeof req.query.language === 'string' ? req.query.language : '',
      category: typeof req.query.category === 'string' ? req.query.category : '',
    });
    sendExploreJson(res, label, { ok: true, circles: Array.isArray(circles) ? circles : [] });
  } catch (e) {
    sendExploreError(res, label, e);
  }
});

app.post('/api/private-circles', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const out = await privateCircleService.createPrivateCircle(req.circleUserId, body);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'bad_title') return res.status(400).json({ ok: false, error: 'bad_title' });
    if (code === 'unauthorized') return res.status(401).json({ ok: false, error: 'unauthorized' });
    console.error('[private-circles create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/context', requireAuth(), async (req, res) => {
  try {
    const ctx = await privateCircleService.getPrivateCircleContext(req.circleUserId, req.params.id);
    if (!ctx) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, ...ctx });
  } catch (e) {
    console.error('[private-circles context]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/members', requireAuth(), async (req, res) => {
  try {
    const members = await privateCircleService.listMembers(req.circleUserId, req.params.id);
    res.status(200).json({ ok: true, members });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles members]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/events', requireAuth(), async (req, res) => {
  try {
    const events = await privateCircleService.listEvents(req.params.id, req.circleUserId);
    res.status(200).json({ ok: true, events });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles events]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/events', requireAuth(), async (req, res) => {
  try {
    const out = await privateCircleService.createEvent(req.circleUserId, req.params.id, req.body || {}, getCircleSocketIo());
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    if (code === 'bad_title') return res.status(400).json({ ok: false, error: 'bad_title' });
    console.error('[private-circles create event]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/notes', requireAuth(), async (req, res) => {
  try {
    const notes = await privateCircleService.listNotes(req.params.id, req.circleUserId);
    res.status(200).json({ ok: true, notes });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles notes]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/notes', requireAuth(), async (req, res) => {
  try {
    const out = await privateCircleService.createNote(req.circleUserId, req.params.id, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles create note]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/teams', requireAuth(), async (req, res) => {
  try {
    const teams = await privateCircleService.listTeams(req.params.id, req.circleUserId);
    res.status(200).json({ ok: true, teams });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles teams]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/join-public', requireAuth(), async (req, res) => {
  try {
    const out = await privateCircleService.joinPublicPrivateCircle(req.circleUserId, req.params.id);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_public' || code === 'member_cap') return res.status(400).json({ ok: false, error: code });
    console.error('[private-circles join public]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/join', requireAuth(), async (req, res) => {
  try {
    const inviteCode = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode : '';
    const out = await privateCircleService.joinByInviteCode(req.circleUserId, inviteCode);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'invite_not_found') return res.status(404).json({ ok: false, error: code });
    if (code === 'invite_expired' || code === 'invite_exhausted' || code === 'member_cap' || code === 'bad_invite') {
      return res.status(400).json({ ok: false, error: code });
    }
    console.error('[private-circles join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/leave', requireAuth(), async (req, res) => {
  try {
    await privateCircleService.leavePrivateCircle(req.circleUserId, req.params.id);
    res.status(200).json({ ok: true });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: code });
    if (code === 'owner_cannot_leave') return res.status(400).json({ ok: false, error: code });
    console.error('[private-circles leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/upgrade', requireAuth(), async (req, res) => {
  try {
    const out = await privateCircleService.applyUpgrade(req.circleUserId, req.params.id);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    if (code === 'not_eligible' || code === 'already_public' || code === 'pending_application') {
      return res.status(400).json({ ok: false, error: code });
    }
    console.error('[private-circles upgrade]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/reports', requireAuth(), async (req, res) => {
  try {
    const out = await privateCircleService.submitReport(req.circleUserId, req.params.id, req.body || {});
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: code });
    console.error('[private-circles report]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/moderate', requireAuth(), async (req, res) => {
  try {
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const targetUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '';
    const out = await privateCircleService.moderateMember(
      req.circleUserId,
      req.params.id,
      targetUserId,
      action,
      req.body || {}
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member' || code === 'forbidden' || code === 'target_not_found') {
      return res.status(403).json({ ok: false, error: code });
    }
    if (code === 'bad_action') return res.status(400).json({ ok: false, error: code });
    console.error('[private-circles moderate]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/onboarding-complete', requireAuth(), async (req, res) => {
  try {
    await privateCircleService.completeOnboarding(req.circleUserId, req.params.id);
    res.status(200).json({ ok: true });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    console.error('[private-circles onboarding]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/private-circles/:id/channels/reorder', requireAuth(), async (req, res) => {
  try {
    await privateCircleService.reorderChannels(req.circleUserId, req.params.id, req.body?.order);
    res.status(200).json({ ok: true });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    console.error('[private-circles reorder]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/private-circles/:id/channels/:channelId', requireAuth(), async (req, res) => {
  try {
    await privateCircleService.updateChannel(req.circleUserId, req.params.id, req.params.channelId, req.body || {});
    res.status(200).json({ ok: true });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_found') return res.status(404).json({ ok: false, error: code });
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    console.error('[private-circles channel patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/members/:targetUserId/role', requireAuth(), async (req, res) => {
  try {
    const roleKey = typeof req.body?.roleKey === 'string' ? req.body.roleKey : '';
    const out = await privateCircleService.setMemberRole(
      req.circleUserId,
      req.params.id,
      req.params.targetUserId,
      roleKey
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'bad_role' || code === 'target_not_found') return res.status(400).json({ ok: false, error: code });
    if (code === 'not_member' || code === 'forbidden') return res.status(403).json({ ok: false, error: code });
    console.error('[private-circles role]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/private-circles/:id/media', requireAuth(), async (req, res) => {
  try {
    const media = await privateCircleService.listMedia(req.params.id, req.circleUserId, {
      limit: Number(req.query.limit) || 60,
    });
    res.status(200).json({ ok: true, media });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[private-circles media]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/private-circles/:id/voice-rooms/start', requireAuth(), async (req, res) => {
  try {
    const kind = req.body?.kind === 'video' ? 'video' : 'voice';
    const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
    const out = await privateCircleService.startPrivateCircleVoiceRoom(
      req.circleUserId,
      req.params.id,
      { kind, title },
      getCircleSocketIo()
    );
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    const code = e && e.code;
    if (code === 'not_member') return res.status(403).json({ ok: false, error: code });
    if (code === 'voice_disabled' || code === 'no_voice_channel') return res.status(400).json({ ok: false, error: code });
    console.error('[private-circles voice start]', e);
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
  const mode = req.body?.mode === 'global' ? 'global' : 'private';
  const priorTurns = Array.isArray(req.body?.priorTurns) ? req.body.priorTurns : [];
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const out = await eddieService.coachEddieInChat({
      chatId,
      requesterUserId: req.circleUserId,
      query,
      mode,
      priorTurns,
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
  if (
    type !== 'text' &&
    type !== 'voice' &&
    type !== 'image' &&
    type !== 'video' &&
    type !== 'location' &&
    type !== 'document'
  ) {
    return res.status(400).json({ ok: false, error: 'invalid_type' });
  }

  let aiAssistantKind = null;
  try {
    aiAssistantKind = await aiAssistantService.getKindForChat(chatId);
    if (aiAssistantKind && type !== 'text') {
      return res.status(400).json({ ok: false, error: 'media_not_allowed' });
    }
  } catch (aiKindErr) {
    console.warn('[ai-assistant kind]', aiKindErr instanceof Error ? aiKindErr.message : aiKindErr);
  }

  if ((type === 'voice' && body.mediaUrl) || type === 'image' || type === 'video' || type === 'document') {
    if (!validateMediaUrls({ ...body, type })) {
      return res.status(400).json({ ok: false, error: 'invalid_media_url' });
    }
  }

  try {
    const threadAnchorPre =
      typeof body.threadAnchorMessageId === 'string' ? body.threadAnchorMessageId.trim() : '';
    const quoteIdPre =
      typeof body.quoteMessageId === 'string'
        ? body.quoteMessageId.trim()
        : !threadAnchorPre && typeof body.replyToMessageId === 'string'
          ? body.replyToMessageId.trim()
          : '';
    const userThreadRoot =
      typeof body.replyToMessageId === 'string' ? body.replyToMessageId.trim() : '';
    let threadParentIsEddie = false;
    let threadParentIsGhost = false;
    if (type === 'text' && userThreadRoot) {
      const parentRow = await one(
        `SELECT m.sender_id, u.display_name
         FROM messages m
         LEFT JOIN users u ON u.id = m.sender_id
         WHERE m.id = ? AND m.chat_id = ? LIMIT 1`,
        [userThreadRoot, chatId]
      );
      threadParentIsEddie = eddieService.isEddieSenderRow(parentRow);
      threadParentIsGhost = eddieService.isGhostSenderRow(parentRow);
    }
    const discussionOpenCmd =
      type === 'text' && eddieService.isDiscussionOpenCommand(body.text);
    const discussionAnchor = threadAnchorPre || quoteIdPre || '';
    const inActiveDiscussion =
      discussionAnchor &&
      (await messageService.isDiscussionSessionActive(chatId, discussionAnchor));
    const agentInvoke =
      type === 'text' && !discussionOpenCmd && !inActiveDiscussion
        ? eddieService.resolveAgentInvoke(body.text, { threadParentIsEddie, threadParentIsGhost })
        : null;
    const message = await messageService.createMessage({
      chatId,
      senderId: req.circleUserId,
      body,
    });
    if (message?.id && !threadAnchorPre) {
      try {
        const officialBroadcastService = require('../officialBroadcastService');
        if (await officialBroadcastService.isOfficialBroadcastChannelChat(chatId)) {
          await officialBroadcastService.registerOfficialPostDiscussion(
            chatId,
            String(message.id),
            Number(message.sentAt || Date.now())
          );
        }
      } catch (regErr) {
        console.warn('[official discussion register]', regErr instanceof Error ? regErr.message : regErr);
      }
    }
    await analyticsService.trackEvent({
      userId: req.circleUserId,
      eventName: 'chat_message_sent',
      payload: { chatId, type },
    });
    let responseMessage = message;
    let ghostModerationReply = null;
    if (message?.id && (type === 'text' || type === 'voice')) {
      try {
        const mod = await ghostModerationService.tryModerateMessage({
          io: getCircleSocketIo(),
          chatId,
          messageId: message.id,
          senderUserId: req.circleUserId,
        });
        if (mod) {
          responseMessage = mod.tombstone;
          ghostModerationReply = mod.ghostReply;
        }
      } catch (modErr) {
        console.warn('[ghost moderation]', modErr instanceof Error ? modErr.message : modErr);
      }
    }
    if (message?.id && type === 'image' && !ghostModerationReply) {
      try {
        const mod = await ghostModerationService.tryModerateImageMessage({
          io: getCircleSocketIo(),
          chatId,
          messageId: message.id,
          senderUserId: req.circleUserId,
        });
        if (mod) {
          responseMessage = mod.tombstone;
          ghostModerationReply = mod.ghostReply;
        }
      } catch (modErr) {
        console.warn('[ghost image moderation]', modErr instanceof Error ? modErr.message : modErr);
      }
    }

    if (responseMessage?.id) {
      await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, responseMessage.id);
      void pushService.notifyNewChatMessage(getCircleSocketIo(), chatId, responseMessage.id).catch((e) =>
        console.warn('[push notify]', e instanceof Error ? e.message : e)
      );
      void privateCircleNotify
        .onPrivateCircleChannelMessage(getCircleSocketIo(), chatId, responseMessage.id, req.circleUserId)
        .catch((e) => console.warn('[pc mention]', e instanceof Error ? e.message : e));
      if (
        (type === 'voice' && message.kind === 'voice') ||
        (type === 'video' && message.kind === 'video')
      ) {
        void voiceTranscriptionService
          .enqueueAutoTranscriptionIfEnabled({
            chatId,
            messageId: message.id,
            senderId: req.circleUserId,
            clientTranscript:
              typeof body.voiceTranscript === 'string' ? body.voiceTranscript : null,
            io: getCircleSocketIo(),
          })
          .catch((e) =>
            console.warn('[media auto-transcribe]', e instanceof Error ? e.message : e)
          );
      }
    }
    let agentReplyPayload = null;
    if (type === 'text' && message?.id && !ghostModerationReply) {
      try {
        const discussionPoll = await eddieService.tryStartDiscussionPollFromUserCommand({
          chatId,
          requesterUserId: req.circleUserId,
          text: typeof body.text === 'string' ? body.text : '',
          quoteMessageId: quoteIdPre,
          threadAnchorMessageId: threadAnchorPre,
          userCommandMessageId: message.id,
        });
        if (discussionPoll?.id) {
          agentReplyPayload = discussionPoll;
          await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, discussionPoll.id);
          void pushService.notifyNewChatMessage(getCircleSocketIo(), chatId, discussionPoll.id).catch((e) =>
            console.warn('[push notify discussion poll]', e instanceof Error ? e.message : e)
          );
        }
      } catch (discErr) {
        console.warn('[discussion poll]', discErr instanceof Error ? discErr.message : discErr);
      }
    }
    if (
      !agentReplyPayload &&
      aiAssistantKind &&
      type === 'text' &&
      message?.id &&
      !ghostModerationReply
    ) {
      try {
        const aiReply = await aiAssistantService.createAssistantReply({
          chatId,
          requesterUserId: req.circleUserId,
          query: typeof body.text === 'string' ? body.text : '',
        });
        if (aiReply?.id) {
          agentReplyPayload = aiReply;
          await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, aiReply.id);
          void pushService.notifyNewChatMessage(getCircleSocketIo(), chatId, aiReply.id).catch((e) =>
            console.warn('[push notify ai-assistant]', e instanceof Error ? e.message : e)
          );
        }
      } catch (aiReplyErr) {
        console.error('[ai-assistant reply]', aiReplyErr);
      }
    }
    if (!agentReplyPayload && !aiAssistantKind && agentInvoke && message?.id && !ghostModerationReply) {
      try {
        /** Thread anchor only inside an existing agent thread; otherwise quote the user's message on the timeline. */
        const publicThreadReply = Boolean(
          userThreadRoot && (threadParentIsEddie || threadParentIsGhost)
        );
        const inAgentThread = agentInvoke.mode === 'thread' || publicThreadReply;
        const eddieReplyTo = inAgentThread ? userThreadRoot || null : message.id;
        const isGhostInvoke = agentInvoke.command === '/ghost';
        const eddieReply =
          inAgentThread
            ? isGhostInvoke
              ? await eddieService.createGhostThreadReply({
                  chatId,
                  requesterUserId: req.circleUserId,
                  query: agentInvoke.query,
                  replyToMessageId: eddieReplyTo,
                })
              : await eddieService.createEddieThreadReply({
                  chatId,
                  requesterUserId: req.circleUserId,
                  query: agentInvoke.query,
                  replyToMessageId: eddieReplyTo,
                })
            : agentInvoke.mode === 'coach'
              ? await eddieService.createEddieCoachReply({
                  chatId,
                  requesterUserId: req.circleUserId,
                  query: agentInvoke.query,
                  replyToMessageId: eddieReplyTo,
                  publicThreadReply,
                })
              : await eddieService.buildAndCreateReply({
                  chatId,
                  requesterUserId: req.circleUserId,
                  commandText: typeof body.text === 'string' ? body.text : '',
                  replyToMessageId: eddieReplyTo,
                  publicThreadReply,
                });
        if (eddieReply) {
          agentReplyPayload = eddieReply;
          await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, eddieReply.id);
          void pushService.notifyNewChatMessage(getCircleSocketIo(), chatId, eddieReply.id).catch((e) =>
            console.warn('[push notify eddie]', e instanceof Error ? e.message : e)
          );
        }
      } catch (eddieError) {
        console.error('[eddie]', eddieError);
      }
    }
    res.status(200).json({
      ok: true,
      message: responseMessage,
      ...(agentReplyPayload ? { agentReply: agentReplyPayload } : {}),
      ...(ghostModerationReply ? { ghostModerationReply } : {}),
    });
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
    if (e.code === 'DISCUSSION_CLOSED') {
      return res.status(409).json({ ok: false, error: 'discussion_closed' });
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
    getCircleSocketIo()?.to(`chat:${chatId}`).emit('receive_message', message);
    if (message?.id) {
      void pushService.notifyNewChatMessage(getCircleSocketIo(), chatId, message.id).catch((e) =>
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
    const fin = await messageService.maybeFinalizeDiscussionPollAfterVote({ chatId, pollId });
    if (fin?.didOpen) {
      if (fin.pollMessageId) {
        await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, fin.pollMessageId);
      }
      if (fin.seedId) {
        await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, fin.seedId);
      }
    } else {
      getCircleSocketIo()?.to(`chat:${chatId}`).emit('receive_message', message);
    }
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
    await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, messageId);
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
    await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, messageId);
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

/** AI voice transcription pipeline (Gemini STT + DeepSeek enhance + optional translate). */
app.post(
  '/api/chats/:chatId/messages/:messageId/voice-transcription/process',
  requireAuth(),
  async (req, res) => {
    const { chatId, messageId } = req.params;
    const body = req.body || {};
    const rl = hit(`voice-transcription:${req.circleUserId}`, { windowMs: 60_000, max: 30 });
    if (!rl.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited' });
    }
    try {
      const asyncMode = body.async !== false;
      const opts = {
        chatId,
        messageId,
        userId: req.circleUserId,
        clientTranscript:
          typeof body.clientTranscript === 'string' ? body.clientTranscript : null,
        enhance: body.enhance !== false,
        targetLang: typeof body.targetLang === 'string' ? body.targetLang : null,
        summarize: Boolean(body.summarize),
        io: getCircleSocketIo(),
      };
      if (asyncMode) {
        voiceTranscriptionService.scheduleVoiceTranscription(opts);
        const row = await one(
          `SELECT voice_transcript_meta FROM messages WHERE id = ? AND chat_id = ?`,
          [messageId, chatId]
        );
        const meta = voiceTranscriptionService.parseVoiceTranscriptMeta(row?.voice_transcript_meta);
        return res.status(202).json({
          ok: true,
          accepted: true,
          meta: meta || { status: 'queued', stage: 'queued' },
        });
      }
      const meta = await voiceTranscriptionService.processVoiceMessageTranscription(opts);
      const row = await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [
        messageId,
        chatId,
      ]);
      const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
      const message = row
        ? await messageService.rowToPayload(row, overlay, req.circleUserId)
        : null;
      res.status(200).json({ ok: true, meta, message });
    } catch (e) {
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      if (e.code === 'GEMINI_DISABLED') {
        return res.status(503).json({ ok: false, error: 'transcription_not_configured' });
      }
      console.error('[voice-transcription process]', e);
      res.status(502).json({
        ok: false,
        error: 'transcription_failed',
        reason: e instanceof Error ? e.message : 'upstream_error',
      });
    }
  }
);

app.get('/api/chats/:chatId/messages/:messageId/voice-transcription', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const row = await one(
      `SELECT voice_transcript, voice_transcript_meta, type FROM messages WHERE id = ? AND chat_id = ?`,
      [messageId, chatId]
    );
    if (!row || !voiceTranscriptionService.TRANSCRIBABLE_MESSAGE_TYPES.has(row.type)) {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    const meta = voiceTranscriptionService.parseVoiceTranscriptMeta(row.voice_transcript_meta);
    res.status(200).json({
      ok: true,
      meta,
      voiceTranscript: row.voice_transcript || null,
      messageKind: row.type,
    });
  } catch (e) {
    console.error('[voice-transcription get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete(
  '/api/chats/:chatId/messages/:messageId/voice-transcription',
  requireAuth(),
  async (req, res) => {
    const { chatId, messageId } = req.params;
    try {
      await voiceTranscriptionService.deleteVoiceTranscript({
        chatId,
        messageId,
        userId: req.circleUserId,
      });
      await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, messageId);
      res.status(200).json({ ok: true });
    } catch (e) {
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      console.error('[voice-transcription delete]', e);
      res.status(500).json({ ok: false, error: 'server_error' });
    }
  }
);

app.post(
  '/api/chats/:chatId/messages/:messageId/voice-transcription/translate',
  requireAuth(),
  async (req, res) => {
    const { chatId, messageId } = req.params;
    const targetLang = String((req.body || {}).targetLang ?? '').trim();
    if (!targetLang) return res.status(400).json({ ok: false, error: 'bad_request' });
    try {
      const meta = await voiceTranscriptionService.translateVoiceTranscript({
        chatId,
        messageId,
        userId: req.circleUserId,
        targetLang,
      });
      await messageService.emitReceiveMessageToChatSockets(getCircleSocketIo(), chatId, messageId);
      res.status(200).json({ ok: true, meta });
    } catch (e) {
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'TRANSLATE_DISABLED') {
        return res.status(503).json({ ok: false, error: 'translate_not_configured' });
      }
      console.error('[voice-transcription translate]', e);
      res.status(502).json({ ok: false, error: 'translate_failed' });
    }
  }
);

app.get('/api/chats/:chatId/voice-transcripts/search', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  try {
    const results = await voiceTranscriptionService.searchVoiceTranscriptsInChat({
      chatId,
      userId: req.circleUserId,
      query,
    });
    res.status(200).json({ ok: true, results });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[voice-transcription search]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-transcription/preferences', requireAuth(), async (req, res) => {
  try {
    const prefs = await voiceTranscriptionService.getVoiceTranscriptionPrefs(req.circleUserId);
    res.status(200).json({ ok: true, ...prefs });
  } catch (e) {
    console.error('[voice-transcription prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/voice-transcription/preferences', requireAuth(), async (req, res) => {
  try {
    const prefs = await voiceTranscriptionService.patchVoiceTranscriptionPrefs(
      req.circleUserId,
      req.body || {}
    );
    res.status(200).json({ ok: true, ...prefs });
  } catch (e) {
    console.error('[voice-transcription prefs put]', e);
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
    /** Recall fields are sender-private — never broadcast the original text to peers. */
    const { canRecall, recallableUntil, recallText, ...publicTombstone } = message;
    getCircleSocketIo()
      ?.to(`chat:${chatId}`)
      .emit('message_deleted', { messageId, message: publicTombstone });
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

app.post('/api/chats/:chatId/messages/:messageId/hide-for-users', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  const userIds = Array.isArray(req.body?.userIds) ? req.body.userIds : [];
  try {
    const result = await messageService.hideMessageForUsers({
      chatId,
      messageId,
      actorUserId: req.circleUserId,
      userIds,
    });
    const io = getCircleSocketIo();
    const payload = {
      chatId,
      messageId,
      hiddenUserIds: result.hiddenUserIds,
      hiddenAt: result.hiddenAt,
    };
    io?.to(`chat:${chatId}`).emit('message_hidden_for_users', payload);
    for (const targetUserId of result.hiddenUserIds) {
      io?.to(`user:${targetUserId}`).emit('message_hidden_for_user', payload);
    }
    res.status(200).json({ ok: true, ...result });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[message hide-for-users]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/chats/:chatId/members', requireAuth(), async (req, res) => {
  try {
    const members = await messageService.listChatMembers(req.circleUserId, req.params.chatId);
    if (!members) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    res.status(200).json({ ok: true, members });
  } catch (e) {
    console.error('[chat members]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/chats/:chatId/messages/:messageId/recall', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    const message = await messageService.recallDeletedMessage({
      chatId,
      messageId,
      userId: req.circleUserId,
    });
    getCircleSocketIo()?.to(`chat:${chatId}`).emit('receive_message', message);
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'RECALL_FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'RECALL_EXPIRED') {
      return res.status(400).json({ ok: false, error: 'recall_expired' });
    }
    console.error('[message recall]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/chats/:chatId/messages/:messageId', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  const text = typeof req.body?.text === 'string' ? req.body.text : '';
  try {
    const message = await messageService.editMessageText({
      chatId,
      messageId,
      userId: req.circleUserId,
      text,
    });
    getCircleSocketIo()?.to(`chat:${chatId}`).emit('receive_message', message);
    res.status(200).json({ ok: true, message });
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'EMPTY_TEXT' || e.code === 'EDIT_UNSUPPORTED') {
      return res.status(400).json({ ok: false, error: String(e.code).toLowerCase() });
    }
    console.error('[message edit]', e);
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
  const hasAi = await userHasAiCompanionEntitlement(req.circleUserId);
  if (!hasAi) {
    return res.status(403).json({ ok: false, error: 'entitlement_required', featureId: 'feat-ai-eddie' });
  }
  try {
    const body = augmentCompanionBodyForStudio(req, req.body || {});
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
        : await aiCompanionGeminiService.companionAiRespond({
            history: body.history,
            message: body.message,
            imageMimeType: body.imageMimeType,
            imageBase64: body.imageBase64,
            intent: body.intent === 'studio' ? 'studio' : 'companion',
            studio: body.intent === 'studio' || body.studio === true,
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
    if (e && e.code === 'DEEPSEEK_DISABLED') {
      return res.status(503).json({
        ok: false,
        error: 'gemini_not_configured',
        reason:
          e instanceof Error
            ? e.message
            : 'Set DEEPSEEK_API_KEY or GEMINI_API_KEY in server/.env and restart the API.',
      });
    }
    if (e && e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e && e.code === 'DEEPSEEK_UPSTREAM') {
      console.warn('[ai-companion/gemini] DeepSeek', e?.message || e);
      return res.status(502).json({
        ok: false,
        error: 'gemini_failed',
        reason: e instanceof Error ? e.message : 'deepseek_upstream_error',
      });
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
  const isStudio = String(req.headers['x-circle-studio'] || '') === '1';
  const rl = isStudio
    ? hit(studioAiKey(req.circleUserId), STUDIO_AI_LIMIT)
    : hit(`ai-companion-gemini:${req.circleUserId}`, { windowMs: 60_000, max: 24 });
  if (!rl.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: rl.retryAfterMs });
  }
  const hasAi = await userHasAiCompanionEntitlement(req.circleUserId);
  if (!hasAi) {
    return res.status(403).json({ ok: false, error: 'entitlement_required', featureId: 'feat-ai-eddie' });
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
    const body = augmentCompanionBodyForStudio(req, req.body || {});
    const intentRaw = body.intent;
    const intent = intentRaw === 'support' ? 'support' : 'companion';
    const onDelta = (text) => {
      sse({ ok: true, reply: text, done: false });
    };
    const full =
      intent === 'support'
        ? await aiSupportAssistantService.supportAssistantRespondStream(req.circleUserId, body, onDelta)
        : await aiCompanionGeminiService.companionAiRespondStream(
            {
              history: body.history,
              message: body.message,
              imageMimeType: body.imageMimeType,
              imageBase64: body.imageBase64,
              intent: body.intent === 'studio' ? 'studio' : 'companion',
              studio: body.intent === 'studio' || body.studio === true,
            },
            onDelta,
            { studio: body.intent === 'studio' || body.studio === true }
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

const localAiClient = require('../localAiClient');

app.get('/api/ai/health', requireAuth(), async (_req, res) => {
  try {
    const health = await localAiClient.health();
    res.status(200).json({ ok: true, sidecar: health });
  } catch (e) {
    res.status(502).json({ ok: false, error: e instanceof Error ? e.message : 'health_failed' });
  }
});

app.post('/api/translate/batch', requireAuth(), async (req, res) => {
  const body = req.body || {};
  const targetLang = typeof body.targetLang === 'string' ? body.targetLang : '';
  const items = Array.isArray(body.items) ? body.items : [];
  if (!targetLang.trim()) {
    return res.status(400).json({ ok: false, error: 'bad_request' });
  }
  try {
    const aiRouter = require('../aiRouter');
    const out = await aiRouter.translateBatch({ items, targetLang });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[translate batch]', e);
    res.status(502).json({
      ok: false,
      error: 'translate_failed',
      reason: e instanceof Error ? e.message : 'upstream_error',
    });
  }
});

app.post('/api/translate', requireAuth(), async (req, res) => {
  const body = req.body || {};
  const text = typeof body.text === 'string' ? body.text : '';
  const targetLang = typeof body.targetLang === 'string' ? body.targetLang : '';
  const autoBulk = body.autoBulk === true || body.source === 'auto';
  try {
    const out = await translateService.translateText({ text, targetLang, autoBulk });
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
}

module.exports = { mountAppRoutes };
