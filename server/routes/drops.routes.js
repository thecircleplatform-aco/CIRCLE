const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit } = require('../rateLimit');
const { one, many, q } = require('../db');
const dropsService = require('../dropsService');
const dropsAudienceService = require('../dropsAudienceService');
const feedService = require('../feedService');
const circleSpaceService = require('../circleSpaceService');
const analyticsService = require('../analyticsService');
const notificationService = require('../notificationService');

function mountDropsRoutes(app, deps) {
  const { PORT, getCircleSocketIo, emitProfileCircleStatsUpdate, readPublicHomepageConfig } = deps;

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
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[drops feed]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

async function handleCreateDrop(req, res) {
  const lim = hit(`drops:create:${req.circleUserId}`, { windowMs: 60_000, max: 20 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  const body = req.body || {};
  if (body.audiencePool === 'platform') {
    const platLim = hit(`drops:platform:${req.circleUserId}`, { windowMs: 86_400_000, max: 5 });
    if (!platLim.ok) {
      return res.status(429).json({ ok: false, error: 'platform_rate_limited', retryAfterMs: platLim.retryAfterMs });
    }
  }
  try {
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
      audienceMode: body.audienceMode,
      audiencePool: body.audiencePool,
      audienceFilters: body.audienceFilters,
      audienceAi: body.audienceAi,
      composerTags: body.composerTags,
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
    if (getCircleSocketIo()) {
      getCircleSocketIo().emit('drops_feed_updated', {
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
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[drops create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
}

app.post('/api/drops', requireAuth(), handleCreateDrop);
app.post('/api/drops/create', requireAuth(), handleCreateDrop);

app.post('/api/drops/audience/preview', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const out = await dropsAudienceService.previewAudience({
      userId: req.circleUserId,
      circleId: body.circleId,
      audienceMode: body.audienceMode,
      audiencePool: body.audiencePool,
      audienceFilters: body.audienceFilters,
      caption: body.caption,
      composerTags: body.composerTags,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[drops audience preview]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/audience/suggest', requireAuth(), async (req, res) => {
  const lim = hit(`drops:audience-suggest:${req.circleUserId}`, { windowMs: 60_000, max: 8 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const body = req.body || {};
    const out = await dropsAudienceService.suggestAudience({
      userId: req.circleUserId,
      circleId: body.circleId,
      caption: body.caption,
      composerTags: body.composerTags,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[drops audience suggest]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/drops/audience/presets', requireAuth(), async (req, res) => {
  try {
    const items = await dropsAudienceService.listAudiencePresets(req.circleUserId);
    res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[drops audience presets list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/drops/audience/presets', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const out = await dropsAudienceService.saveAudiencePreset(req.circleUserId, {
      id: body.id,
      label: body.label,
      payload: body.payload,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[drops audience presets save]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/drops/audience/presets/:presetId', requireAuth(), async (req, res) => {
  try {
    await dropsAudienceService.deleteAudiencePreset(req.circleUserId, req.params.presetId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[drops audience presets delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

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
    if (getCircleSocketIo()) {
      getCircleSocketIo().emit('drops_feed_updated', {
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
    if (getCircleSocketIo()) {
      getCircleSocketIo().emit('drops_feed_updated', {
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
    if (canon && getCircleSocketIo()) {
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

}

module.exports = { mountDropsRoutes };
