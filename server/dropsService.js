const crypto = require('crypto');
const { many, one, q } = require('./db');
const dropsRecommendation = require('./dropsRecommendation');
const dropsAudienceService = require('./dropsAudienceService');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function safeJsonParse(raw, fallback) {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeFeedMode(mode) {
  const m = String(mode || 'for_you').toLowerCase();
  if (m === 'following' || m === 'circling') return 'circling';
  if (m === 'latest') return 'latest';
  if (m === 'trending') return 'trending';
  return 'for_you';
}

async function getDropsLimits() {
  const row = await one(`SELECT value_json FROM app_config WHERE key = 'drops.limits' LIMIT 1`);
  const d = safeJsonParse(row?.value_json, {});
  return {
    maxVideoSec: Math.min(75, Math.max(15, Number(d.maxVideoSec) || 60)),
    maxImagesPerPost: Math.min(20, Math.max(1, Number(d.maxImagesPerPost) || 8)),
    postCooldownSec: Math.max(0, Number(d.postCooldownSec) || 5),
    trendingWindowHours: Math.max(6, Number(d.trendingWindowHours) || 24),
    moderationSensitivity: Number(d.moderationSensitivity) || 0.5,
  };
}

async function getTrendingBlocklist() {
  const row = await one(`SELECT value_json FROM app_config WHERE key = 'drops.trendingBlocklist' LIMIT 1`);
  const arr = safeJsonParse(row?.value_json, []);
  return new Set(Array.isArray(arr) ? arr.map(String) : []);
}

async function assertCanPost(userId) {
  const u = await one(
    `SELECT posting_muted_until, account_status FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  if (!u) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (String(u.account_status || '') === 'suspended') {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const mutedUntil = Number(u.posting_muted_until || 0);
  if (mutedUntil > now()) {
    const err = new Error('POSTING_MUTED');
    err.code = 'POSTING_MUTED';
    throw err;
  }
}

async function assertCooldown(userId, cooldownSec) {
  if (!cooldownSec) return;
  const last = await one(
    `SELECT created_at FROM posts WHERE author_user_id = ? ORDER BY created_at DESC LIMIT 1`,
    [userId]
  );
  if (last && now() - Number(last.created_at) < cooldownSec * 1000) {
    const err = new Error('COOLDOWN');
    err.code = 'COOLDOWN';
    throw err;
  }
}

async function detectSpamSignals({ userId, text }) {
  const normalized = String(text || '').trim().toLowerCase();
  if (!normalized) return { moderationState: 'review', visibilityScore: 0.2 };
  const repeated = await one(
    `SELECT COUNT(*)::bigint AS c
     FROM posts
     WHERE author_user_id = ?
       AND LOWER(text) = ?
       AND created_at > ?`,
    [userId, normalized, now() - 24 * 3_600_000]
  );
  const recentCount = Number(repeated?.c || 0);
  if (recentCount >= 2) return { moderationState: 'review', visibilityScore: 0.35 };
  if (normalized.length < 3) return { moderationState: 'review', visibilityScore: 0.25 };
  return { moderationState: 'ok', visibilityScore: 1.0 };
}

async function addSignal({ userId, postId, signalType, value = 1, meta = null }) {
  await q(
    `INSERT INTO feed_signals (id, user_id, post_id, signal_type, signal_value, meta, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [newId(), userId, postId || null, signalType, value, meta ? JSON.stringify(meta) : null, now()]
  );
}

async function bumpInterest(userId, topic, delta) {
  const safe = dropsRecommendation.normalizeTopic(topic) || 'general';
  await q(
    `INSERT INTO user_interests (user_id, topic, weight, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, topic)
     DO UPDATE SET
       weight = LEAST(5.0, GREATEST(0.05, user_interests.weight + EXCLUDED.weight)),
       updated_at = EXCLUDED.updated_at`,
    [userId, safe, delta, now()]
  );
}

async function seedDropsPosts() {
  const any = await one('SELECT id FROM posts LIMIT 1');
  if (any) return;
  const ts = now();
  const rows = await many(
    `SELECT id, slug, title
     FROM circles
     WHERE id <> 'main'
     ORDER BY sort_order ASC
     LIMIT 5`
  );
  if (!rows.length) return;
  for (const c of rows) {
    await q(
      `INSERT INTO posts (
        id, author_user_id, circle_id, visibility, text, original_text, image_url,
        language_code, translated_cache, moderation_state, visibility_score, created_at,
        post_type, payload_json, detected_topics_json
      ) VALUES (?, ?, ?, 'circle', ?, ?, NULL, 'en', '{}', 'ok', 1.0, ?, 'text', '{}', ?)`,
      [
        newId(),
        (await one(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`))?.id || null,
        c.id,
        `What are you building in ${c.title} today?`,
        `What are you building in ${c.title} today?`,
        ts - Math.floor(Math.random() * 8 * 3_600_000),
        JSON.stringify(['general']),
      ]
    ).catch(() => {});
  }
}

function inferPostType({ text, imageUrl, videoUrl, imageUrls, payload, explicit }) {
  const ex = String(explicit || '').toLowerCase();
  const valid = new Set(['text', 'image', 'carousel', 'question', 'poll', 'link', 'video']);
  if (valid.has(ex)) return ex;
  const imgs = Array.isArray(imageUrls) ? imageUrls.filter(Boolean) : [];
  if (videoUrl) return 'video';
  if (imgs.length > 1) return 'carousel';
  if (imageUrl || imgs.length === 1) return 'image';
  const p = payload && typeof payload === 'object' ? payload : {};
  if (Array.isArray(p.options) && p.options.length >= 2) return 'poll';
  if (p.url && String(p.url).trim()) return 'link';
  const t = String(text || '').trim();
  if (t.endsWith('?') || p.prompt) return 'question';
  return 'text';
}

async function createDrop({
  userId,
  text,
  imageUrl,
  imageUrls,
  videoUrl,
  videoDurationMs,
  circleId,
  visibility = 'circle',
  languageCode = 'en',
  postType: postTypeIn,
  payload: payloadIn,
  audienceMode,
  audiencePool,
  audienceFilters,
  audienceAi,
  composerTags,
}) {
  await assertCanPost(userId);
  const limits = await getDropsLimits();
  await assertCooldown(userId, limits.postCooldownSec);

  const safeTextRaw = String(text || '').trim().slice(0, 600);
  const imgs = Array.isArray(imageUrls) ? imageUrls.map((u) => String(u || '').trim()).filter(Boolean).slice(0, limits.maxImagesPerPost) : [];
  const safeImageSingle = imageUrl ? String(imageUrl).trim().slice(0, 2048) : imgs[0] || null;
  const safeVideo = videoUrl ? String(videoUrl).trim().slice(0, 2048) : null;
  const vdMs = Number(videoDurationMs) || 0;
  if (safeVideo && vdMs > limits.maxVideoSec * 1000) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (safeVideo && vdMs <= 0 && limits.maxVideoSec < 999) {
    // allow unknown duration only if no strict client sent — still allow post
  }

  const payload = payloadIn && typeof payloadIn === 'object' ? payloadIn : {};
  const postType = inferPostType({
    text: safeTextRaw,
    imageUrl: safeImageSingle,
    videoUrl: safeVideo,
    imageUrls: imgs,
    payload,
    explicit: postTypeIn,
  });

  if (postType === 'poll') {
    const opts = Array.isArray(payload.options) ? payload.options.map((o) => String(o).trim()).filter(Boolean) : [];
    if (opts.length < 2 || opts.length > 8) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  }
  if (postType === 'carousel' && imgs.length < 2) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const safeText =
    safeTextRaw ||
    (safeVideo ? 'Video drop' : '') ||
    (postType === 'poll' ? 'Poll' : '') ||
    (postType === 'link' && payload.url ? `Link: ${String(payload.url).slice(0, 80)}` : '') ||
    (postType === 'question' ? 'Question' : '') ||
    (safeImageSingle || imgs[0] ? 'Photo drop' : '');
  if (!safeText && !safeVideo && !safeImageSingle && imgs.length === 0) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const safeVisibility = visibility === 'public' ? 'public' : 'circle';
  const safeLang = String(languageCode || 'en').trim().slice(0, 12) || 'en';
  const spam = await detectSpamSignals({ userId, text: safeText });
  const id = newId();
  const chosenCircleId = circleId ? String(circleId).trim() : null;
  if (chosenCircleId) {
    await dropsAudienceService.assertIsCircleMember(userId, chosenCircleId);
  }

  const safeAudienceMode = dropsAudienceService.normalizeAudienceMode(audienceMode);
  const safeAudiencePool = dropsAudienceService.normalizeAudiencePool(audiencePool);
  const safeAudienceFilters = dropsAudienceService.normalizeAudienceFilters(audienceFilters);
  const safeAudienceAi =
    audienceAi && typeof audienceAi === 'object'
      ? JSON.stringify(audienceAi).slice(0, 8000)
      : '{}';
  const captionTags = [
    ...new Set([
      ...dropsAudienceService.extractHashtagsFromText(safeTextRaw || safeText),
      ...(Array.isArray(composerTags) ? composerTags.map((t) => String(t).toLowerCase()) : []),
    ]),
  ];
  const composerTagsJson = JSON.stringify(captionTags).slice(0, 4000);

  const circleRow = chosenCircleId ? await one(`SELECT slug FROM circles WHERE id = ? LIMIT 1`, [chosenCircleId]) : null;
  const slug = circleRow?.slug || null;
  let topics = dropsRecommendation.extractTopicsFromText(safeTextRaw || safeText, slug);
  try {
    const aiRouter = require('./aiRouter');
    const tagged = await aiRouter.tagDrop({ text: safeTextRaw || safeText, circleSlug: slug });
    if (Array.isArray(tagged?.topics) && tagged.topics.length) {
      topics = [...new Set([...tagged.topics, ...topics])].slice(0, 4);
    }
  } catch (e) {
    console.warn('[drops tagDrop]', e instanceof Error ? e.message : e);
  }
  const topicsJson = JSON.stringify(topics);
  const risk = dropsRecommendation.computeTextRiskScore(safeTextRaw + JSON.stringify(payload));
  const sens = limits.moderationSensitivity;
  let modState = spam.moderationState;
  let visScore = spam.visibilityScore;
  if (risk > 0.55 + sens * 0.2) {
    modState = 'review';
    visScore = Math.min(visScore, 0.45);
  }

  let finalPayload =
    postType === 'carousel'
      ? { ...payload, images: imgs.length ? imgs : payload.images || [] }
      : { ...payload };
  if (postType === 'poll') {
    const opts = Array.isArray(payload.options) ? payload.options.map((o) => String(o).trim()).filter(Boolean) : [];
    const optionIds = opts.map((_, i) => `opt_${i}`);
    finalPayload = { ...payload, options: opts, optionIds };
  }
  if (chosenCircleId) {
    const adminRow = await one(
      `SELECT badge_label FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ? LIMIT 1`,
      [chosenCircleId, userId]
    );
    if (adminRow || payload.adminShared === true) {
      if (!adminRow) {
        const err = new Error('FORBIDDEN');
        err.code = 'FORBIDDEN';
        throw err;
      }
      finalPayload = {
        ...finalPayload,
        adminShared: true,
        adminBadge: String(adminRow.badge_label || 'Admin'),
      };
    }
  }
  const finalPayloadStr = JSON.stringify(finalPayload).slice(0, 48_000);

  const coverImage = safeImageSingle || imgs[0] || null;

  await q(
    `INSERT INTO posts (
      id, author_user_id, circle_id, visibility, text, original_text, image_url, video_url,
      language_code, translated_cache, moderation_state, visibility_score, created_at,
      post_type, payload_json, detected_topics_json, reach_state, view_count, ai_risk_score, video_duration_ms, updated_at,
      audience_mode, audience_pool, audience_filters_json, audience_ai_json, composer_tags_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?, ?, ?, ?, 'normal', 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      chosenCircleId || null,
      safeVisibility,
      safeText,
      safeTextRaw || safeText,
      coverImage,
      safeVideo,
      safeLang,
      modState,
      visScore,
      now(),
      postType,
      finalPayloadStr,
      topicsJson,
      risk,
      vdMs || null,
      now(),
      safeAudienceMode,
      safeAudiencePool,
      JSON.stringify(safeAudienceFilters),
      safeAudienceAi,
      composerTagsJson,
    ]
  );

  if (safeAudienceMode === 'restrict' && dropsAudienceService.hasActiveFilters(safeAudienceFilters)) {
    const candidates = await dropsAudienceService.buildRestrictCandidates({
      authorUserId: userId,
      circleId: chosenCircleId,
      pool: safeAudiencePool,
      filters: safeAudienceFilters,
      captionTags,
    });
    await dropsAudienceService.persistAudienceCandidates(id, candidates);
  }

  const primaryTopic = topics[0] || 'general';
  await bumpInterest(userId, primaryTopic, 0.14);
  await addSignal({ userId, postId: id, signalType: 'reply', value: 0.5, meta: { created: true } });

  if (risk >= 0.35 + sens * 0.15) {
    await q(
      `INSERT INTO drops_ai_review_queue (id, post_id, kind, score, payload_json, status, created_at)
       VALUES (?, ?, 'text_risk', ?, ?, 'pending', ?)`,
      [newId(), id, risk, JSON.stringify({ topics }), now()]
    ).catch(() => {});
  }

  return id;
}

function mapRow(r, topicOverride) {
  const payload = safeJsonParse(r.payload_json, {});
  const detectedTopics = safeJsonParse(r.detected_topics_json, []);
  const topic =
    topicOverride ||
    (Array.isArray(detectedTopics) && detectedTopics.length ? detectedTopics[0] : dropsRecommendation.inferLegacyTopic(r.text, r.circle_slug));
  return {
    id: r.id,
    authorUserId: r.author_user_id,
    authorName: r.display_name || 'Circle user',
    authorAvatarUrl: r.avatar_url || null,
    circleId: r.circle_id || null,
    circleSlug: r.circle_slug || 'public',
    circleTitle: r.circle_title || 'Public Profile',
    visibility: r.visibility,
    text: r.text,
    originalText: r.original_text,
    imageUrl: r.image_url || null,
    videoUrl: r.video_url || null,
    languageCode: r.language_code || 'en',
    translatedCache: r.translated_cache ? String(r.translated_cache) : '{}',
    moderationState: r.moderation_state || 'ok',
    visibilityScore: Number(r.visibility_score || 1),
    createdAt: Number(r.created_at || 0),
    likeCount: Number(r.like_count || 0),
    replyCount: Number(r.reply_count || 0),
    redropCount: Number(r.redrop_count || 0),
    likedByMe: Boolean(r.liked_by_me),
    savedByMe: Boolean(r.saved_by_me),
    authorCircledByMe: Boolean(r.author_followed_by_me),
    authorFollowedByMe: Boolean(r.author_followed_by_me),
    topic,
    postType: r.post_type || 'text',
    payload,
    detectedTopics: Array.isArray(detectedTopics) ? detectedTopics : [],
    reachState: r.reach_state || 'normal',
    viewCount: Number(r.view_count || 0),
    aiRiskScore: Number(r.ai_risk_score || 0),
    videoDurationMs: r.video_duration_ms != null ? Number(r.video_duration_ms) : null,
    authorTotalViews: Number(r.author_total_views || 0),
    authorTotalLikes: Number(r.author_total_likes || 0),
    authorCirclesGained: Number(r.author_circles_gained || 0),
    authorWeeklyGrowth: Number(r.author_weekly_growth || 0),
    audienceMode: r.audience_mode || 'everyone',
    audiencePool: r.audience_pool || 'circle_members',
    audienceFilters: safeJsonParse(r.audience_filters_json, {}),
    composerTags: safeJsonParse(r.composer_tags_json, []),
  };
}

const FEED_AUDIENCE_SQL = dropsAudienceService.buildFeedAudienceSql();

async function fetchPostRows({ userId, extraWhere, params, orderBy, limit }) {
  return many(
    `SELECT p.id,
            p.author_user_id,
            p.circle_id,
            p.visibility,
            p.text,
            p.original_text,
            p.image_url,
            p.video_url,
            p.language_code,
            p.translated_cache,
            p.moderation_state,
            p.visibility_score,
            p.created_at,
            p.post_type,
            p.payload_json,
            p.detected_topics_json,
            p.reach_state,
            p.view_count,
            p.ai_risk_score,
            p.video_duration_ms,
            p.audience_mode,
            p.audience_pool,
            p.audience_filters_json,
            p.composer_tags_json,
            COALESCE((
              SELECT SUM(ap.view_count)::bigint
              FROM posts ap
              WHERE ap.author_user_id = p.author_user_id
            ), 0)::bigint AS author_total_views,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM likes lk
              JOIN posts lp ON lp.id = lk.post_id
              WHERE lp.author_user_id = p.author_user_id
            ), 0)::bigint AS author_total_likes,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM follows ff
              WHERE ff.target_user_id = p.author_user_id
            ), 0)::bigint AS author_circles_gained,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM follows fw
              WHERE fw.target_user_id = p.author_user_id
                AND fw.created_at > ?
            ), 0)::bigint AS author_weekly_growth,
            u.display_name,
            u.avatar_url,
            c.slug AS circle_slug,
            c.title AS circle_title,
            COALESCE(l.like_count, 0)::bigint AS like_count,
            COALESCE(r.reply_count, 0)::bigint AS reply_count,
            COALESCE(rd.redrop_count, 0)::bigint AS redrop_count,
            EXISTS(SELECT 1 FROM likes ml WHERE ml.post_id = p.id AND ml.user_id = ?) AS liked_by_me,
            EXISTS(SELECT 1 FROM saved_posts sp WHERE sp.post_id = p.id AND sp.user_id = ?) AS saved_by_me,
            EXISTS(SELECT 1 FROM follows fo WHERE fo.follower_user_id = ? AND fo.target_user_id = p.author_user_id) AS author_followed_by_me
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_user_id
     LEFT JOIN circles c ON c.id = p.circle_id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS like_count FROM likes GROUP BY post_id) l ON l.post_id = p.id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS reply_count FROM replies GROUP BY post_id) r ON r.post_id = p.id
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS redrop_count
       FROM feed_signals WHERE signal_type = 'redrop' GROUP BY post_id
     ) rd ON rd.post_id = p.id
     WHERE p.moderation_state <> 'blocked'
       AND p.reach_state <> 'frozen'
       ${FEED_AUDIENCE_SQL}
       ${extraWhere}
     ${orderBy}
     LIMIT ?`,
    [now() - 7 * 24 * 3_600_000, userId, userId, userId, userId, userId, userId, ...params, limit]
  );
}

async function getVelocityMap(postIds, sinceMs) {
  if (!postIds.length) return new Map();
  const rows = await many(
    `SELECT post_id, signal_type, COUNT(*)::bigint AS c
     FROM feed_signals
     WHERE post_id = ANY(?::text[]) AND created_at > ?
     GROUP BY post_id, signal_type`,
    [postIds, sinceMs]
  );
  const m = new Map();
  for (const row of rows) {
    const pid = String(row.post_id);
    if (!m.has(pid)) m.set(pid, { like: 0, reply: 0, save: 0, view: 0 });
    const b = m.get(pid);
    const c = Number(row.c || 0);
    const t = String(row.signal_type);
    if (t === 'like') b.like += c;
    else if (t === 'reply') b.reply += c;
    else if (t === 'save') b.save += c;
    else if (t === 'view') b.view += c;
  }
  return m;
}

async function getAuthorPostCounts(authorIds) {
  if (!authorIds.length) return new Map();
  const rows = await many(
    `SELECT author_user_id, COUNT(*)::bigint AS c FROM posts WHERE author_user_id = ANY(?::text[]) GROUP BY author_user_id`,
    [authorIds]
  );
  return new Map(rows.map((r) => [String(r.author_user_id), Number(r.c || 0)]));
}

function trendingHotness(post, vel, limits) {
  const v = vel.get(post.id) || { like: 0, reply: 0, save: 0, view: 0 };
  const wMs = limits.trendingWindowHours * 3_600_000;
  const ageDecay = Math.max(0.15, 1 - Math.max(0, now() - post.createdAt) / (wMs * 3));
  return (
    v.like * 1.25 +
    v.reply * 1.55 +
    v.save * 1.35 +
    v.view * 0.05 +
    Math.log1p(post.likeCount + post.replyCount * 2) * 0.6 +
    ageDecay * 0.4
  );
}

function forYouScore(post, topicWeights, followingSet, userLang, viewerRow = null) {
  const ageHours = Math.max(0, (now() - post.createdAt) / 3_600_000);
  const freshness = Math.max(0.06, 1 - ageHours / 72);
  const engagement = Math.min(1.8, (post.likeCount * 1.1 + post.replyCount * 1.4 + post.redropCount * 1.8) / 15);
  const quality = post.visibilityScore;
  const circledBoost = followingSet.has(post.authorUserId || '') ? 1.2 : 0.88;
  const interest = dropsRecommendation.scorePersonalization(post, topicWeights, userLang);
  const captionTags = Array.isArray(post.composerTags) ? post.composerTags : [];
  const audienceBoost = viewerRow
    ? dropsAudienceService.computePromoteBoost(post, viewerRow, captionTags)
    : 0;
  return (
    freshness * 0.22 +
    engagement * 0.24 +
    quality * 0.12 +
    interest * 0.26 +
    circledBoost * 0.16 +
    audienceBoost
  );
}

function topicTag(post) {
  const first = Array.isArray(post.detectedTopics) && post.detectedTopics.length ? post.detectedTopics[0] : post.topic;
  return dropsRecommendation.normalizeTopic(first) || 'general';
}

function creatorPenalty(creatorCount) {
  if (creatorCount <= 0) return 1;
  if (creatorCount === 1) return 0.8;
  return 0.45;
}

function mixForYouFeed(candidates, { lim, topicWeights, followingSet, userLang, velocityMap, limits, blocklist, viewerRow = null }) {
  const scored = candidates
    .filter((p) => !blocklist.has(p.id))
    .map((p) => {
      const topic = topicTag(p);
      const text = String(p.originalText || p.text || '').toLowerCase();
      const isFunny = topic === 'funny' || /\b(meme|lol|joke|lmao|funny)\b/.test(text);
      const isUseful = topic === 'study' || topic === 'news' || topic === 'tech' || /\b(how to|guide|tips|learn|study)\b/.test(text);
      return {
        post: p,
        topic,
        personal: forYouScore(p, topicWeights, followingSet, userLang, viewerRow),
        trending: trendingHotness(p, velocityMap, limits),
        circled: followingSet.has(p.authorUserId) ? 1 : 0,
        fresh: dropsRecommendation.scoreFreshAuthor(p._authorPostCount),
        isFunny,
        isUseful,
      };
    });
  const personalPool = [...scored].sort((a, b) => b.personal - a.personal);
  const trendPool = [...scored].sort((a, b) => b.trending - a.trending);
  const freshPool = scored.filter((s) => s.fresh > 1).sort((a, b) => b.personal - a.personal);
  const funnyPool = scored.filter((s) => s.isFunny).sort((a, b) => b.personal - a.personal);
  const usefulPool = scored.filter((s) => s.isUseful).sort((a, b) => b.personal - a.personal);

  const out = [];
  const used = new Set();
  const creatorHits = new Map();
  const topicHits = new Map();
  const canTake = (post) => {
    const c = creatorHits.get(post.authorUserId) || 0;
    if (out.length < 10 && c >= 2) return false;
    return true;
  };
  const record = (post, topic) => {
    used.add(post.id);
    out.push(post);
    creatorHits.set(post.authorUserId, (creatorHits.get(post.authorUserId) || 0) + 1);
    topicHits.set(topic, (topicHits.get(topic) || 0) + 1);
  };
  const takeTop = (pool, q) => {
    let count = 0;
    for (const s of pool) {
      if (count >= q) break;
      if (used.has(s.post.id)) continue;
      if (!canTake(s.post)) continue;
      record(s.post, s.topic);
      count += 1;
    }
  };
  const takeDiscovery = (q) => {
    let count = 0;
    const pool = [...personalPool].sort((a, b) => b.fresh - a.fresh || b.personal - a.personal);
    for (const s of pool) {
      if (count >= q) break;
      if (used.has(s.post.id)) continue;
      if (!canTake(s.post)) continue;
      if ((creatorHits.get(s.post.authorUserId) || 0) > 0) continue;
      record(s.post, s.topic);
      count += 1;
    }
  };
  const takeSurprise = (q) => {
    let count = 0;
    const pool = [...personalPool].sort((a, b) => {
      const at = topicHits.get(a.topic) || 0;
      const bt = topicHits.get(b.topic) || 0;
      return at - bt || b.personal - a.personal;
    });
    for (const s of pool) {
      if (count >= q) break;
      if (used.has(s.post.id)) continue;
      if (!canTake(s.post)) continue;
      if ((topicHits.get(s.topic) || 0) > 0) continue;
      record(s.post, s.topic);
      count += 1;
    }
  };

  const firstWindow = Math.min(10, lim);
  if (firstWindow > 0) {
    takeTop(personalPool, 3);
    takeTop(trendPool, 2);
    takeDiscovery(2);
    takeTop(funnyPool, 1);
    takeTop(usefulPool, 1);
    takeSurprise(1);
    for (const s of personalPool) {
      if (out.length >= firstWindow) break;
      if (used.has(s.post.id)) continue;
      if (!canTake(s.post)) continue;
      record(s.post, s.topic);
    }
  }

  const n = lim;
  const adaptivePool = [...personalPool].sort((a, b) => {
    const aCreator = creatorPenalty(creatorHits.get(a.post.authorUserId) || 0);
    const bCreator = creatorPenalty(creatorHits.get(b.post.authorUserId) || 0);
    const aTopic = 1 / (1 + (topicHits.get(a.topic) || 0));
    const bTopic = 1 / (1 + (topicHits.get(b.topic) || 0));
    const aScore = a.personal * 0.62 + a.trending * 0.32 + aCreator * 0.04 + aTopic * 0.02;
    const bScore = b.personal * 0.62 + b.trending * 0.32 + bCreator * 0.04 + bTopic * 0.02;
    return bScore - aScore;
  });
  for (const s of adaptivePool) {
    if (out.length >= n) break;
    if (used.has(s.post.id)) continue;
    if (!canTake(s.post)) continue;
    record(s.post, s.topic);
  }
  return out.slice(0, n);
}

async function recordUniqueViews(viewerId, posts, viewerRow = null) {
  for (const p of posts.slice(0, 14)) {
    const ins = await q(
      `INSERT INTO drop_views (user_id, post_id, seen_at) VALUES (?, ?, ?)
       ON CONFLICT (user_id, post_id) DO NOTHING`,
      [viewerId, p.id, now()]
    );
    if (ins.rowCount > 0) {
      await q(`UPDATE posts SET view_count = view_count + 1, updated_at = ? WHERE id = ?`, [now(), p.id]);
      if (viewerRow) {
        await dropsAudienceService.recordAudienceView({ postId: p.id, viewerId, viewerRow }).catch(() => {});
      }
    }
  }
}

async function buildCircleFeedFilter({ circleId, userId, one: oneFn = one }) {
  const circleIdTrim = circleId ? String(circleId).trim() : '';
  if (!circleIdTrim) {
    return { circleFilter: '', circleParams: [] };
  }

  const circle = await oneFn(`SELECT id FROM circles WHERE id = ? LIMIT 1`, [circleIdTrim]);
  if (!circle?.id) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }

  const member = await oneFn(
    `SELECT 1 AS ok FROM chat_members cm
     INNER JOIN circles c ON c.chat_id = cm.chat_id AND c.id = ?
     WHERE cm.user_id = ? LIMIT 1`,
    [circleIdTrim, userId]
  );
  if (!member?.ok) {
    const err = new Error('NOT_MEMBER');
    err.code = 'NOT_MEMBER';
    throw err;
  }

  return { circleFilter: ' AND p.circle_id = ?', circleParams: [circleIdTrim] };
}

async function listDropsFeed({ userId, mode = 'for_you', topic = null, limit = 20, cursor = null, circleId = null }) {
  const lim = Math.min(40, Math.max(8, Number(limit) || 20));
  const modeNorm = normalizeFeedMode(mode);
  const limits = await getDropsLimits();
  const blocklist = await getTrendingBlocklist();
  const sinceVel = now() - limits.trendingWindowHours * 3_600_000;

  const userRow = await one(
    `SELECT translation_lang, country, gender, age, profile_interests, profile_languages, last_profile_active_at
     FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  const userLang = String(userRow?.translation_lang || 'en').slice(0, 12);

  const interests = await many(`SELECT topic, weight FROM user_interests WHERE user_id = ?`, [userId]);
  const topicWeights = new Map(interests.map((r) => [dropsRecommendation.normalizeTopic(r.topic), Number(r.weight || 0.35)]));
  const follows = await many(`SELECT target_user_id FROM follows WHERE follower_user_id = ?`, [userId]);
  const followingSet = new Set(follows.map((r) => String(r.target_user_id)));

  const topicNeedle = dropsRecommendation.normalizeTopic(topic);
  const topicFilter = topicNeedle
    ? `AND (COALESCE(c.slug, '') = ? OR LOWER(p.text) LIKE ? OR LOWER(COALESCE(p.detected_topics_json, '')) LIKE ?)`
    : '';
  const cursorMs = cursor ? Number(cursor) : null;
  const cursorWhere = cursorMs ? 'AND p.created_at < ?' : '';

  const topicParams = topicNeedle
    ? [topicNeedle, `%${topicNeedle}%`, `%${topicNeedle}%`]
    : [];
  const cursorParams = cursorMs ? [cursorMs] : [];

  const { circleFilter, circleParams } = await buildCircleFeedFilter({ circleId, userId });

  let rows;
  if (modeNorm === 'circling') {
    rows = await many(
      `SELECT p.id,
            p.author_user_id,
            p.circle_id,
            p.visibility,
            p.text,
            p.original_text,
            p.image_url,
            p.video_url,
            p.language_code,
            p.translated_cache,
            p.moderation_state,
            p.visibility_score,
            p.created_at,
            p.post_type,
            p.payload_json,
            p.detected_topics_json,
            p.reach_state,
            p.view_count,
            p.ai_risk_score,
            p.video_duration_ms,
            p.audience_mode,
            p.audience_pool,
            p.audience_filters_json,
            p.composer_tags_json,
            COALESCE((
              SELECT SUM(ap.view_count)::bigint
              FROM posts ap
              WHERE ap.author_user_id = p.author_user_id
            ), 0)::bigint AS author_total_views,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM likes lk
              JOIN posts lp ON lp.id = lk.post_id
              WHERE lp.author_user_id = p.author_user_id
            ), 0)::bigint AS author_total_likes,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM follows ff
              WHERE ff.target_user_id = p.author_user_id
            ), 0)::bigint AS author_circles_gained,
            COALESCE((
              SELECT COUNT(*)::bigint
              FROM follows fw
              WHERE fw.target_user_id = p.author_user_id
                AND fw.created_at > ?
            ), 0)::bigint AS author_weekly_growth,
            u.display_name,
            u.avatar_url,
            c.slug AS circle_slug,
            c.title AS circle_title,
            COALESCE(l.like_count, 0)::bigint AS like_count,
            COALESCE(r.reply_count, 0)::bigint AS reply_count,
            COALESCE(rd.redrop_count, 0)::bigint AS redrop_count,
            EXISTS(SELECT 1 FROM likes ml WHERE ml.post_id = p.id AND ml.user_id = ?) AS liked_by_me,
            EXISTS(SELECT 1 FROM saved_posts sp WHERE sp.post_id = p.id AND sp.user_id = ?) AS saved_by_me,
            EXISTS(SELECT 1 FROM follows fo WHERE fo.follower_user_id = ? AND fo.target_user_id = p.author_user_id) AS author_followed_by_me
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_user_id
     LEFT JOIN circles c ON c.id = p.circle_id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS like_count FROM likes GROUP BY post_id) l ON l.post_id = p.id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS reply_count FROM replies GROUP BY post_id) r ON r.post_id = p.id
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS redrop_count
       FROM feed_signals WHERE signal_type = 'redrop' GROUP BY post_id
     ) rd ON rd.post_id = p.id
     INNER JOIN follows fw ON fw.follower_user_id = ? AND fw.target_user_id = p.author_user_id
     WHERE p.moderation_state <> 'blocked' AND p.reach_state <> 'frozen'
       ${FEED_AUDIENCE_SQL}
       ${cursorWhere}
       ${topicFilter}
       ${circleFilter}
     ORDER BY p.created_at DESC
     LIMIT ?`,
      [now() - 7 * 24 * 3_600_000, userId, userId, userId, userId, userId, userId, userId, ...cursorParams, ...topicParams, ...circleParams, lim * 2]
    );
  } else if (modeNorm === 'latest') {
    rows = await fetchPostRows({
      userId,
      extraWhere: `${cursorWhere} ${topicFilter} ${circleFilter}`,
      params: [...cursorParams, ...topicParams, ...circleParams],
      orderBy: 'ORDER BY p.created_at DESC',
      limit: lim * 2,
    });
  } else {
    const fetchN = modeNorm === 'trending' ? 180 : 220;
    rows = await fetchPostRows({
      userId,
      extraWhere: `AND p.created_at > ? ${cursorWhere} ${topicFilter} ${circleFilter}`,
      params: [now() - 72 * 3_600_000, ...cursorParams, ...topicParams, ...circleParams],
      orderBy: 'ORDER BY p.created_at DESC',
      limit: fetchN,
    });
  }

  let mapped = rows.map((r) => mapRow(r));
  if (modeNorm === 'trending') {
    const ids = mapped.map((p) => p.id);
    const vel = await getVelocityMap(ids, sinceVel);
    const overrideRows = await many(`SELECT post_id, action FROM trending_overrides`);
    const featured = new Set(overrideRows.filter((o) => o.action === 'featured').map((o) => String(o.post_id)));
    const blockedTr = new Set(overrideRows.filter((o) => o.action === 'blocked').map((o) => String(o.post_id)));
    mapped = mapped.filter((p) => !blockedTr.has(p.id) && !blocklist.has(p.id));
    mapped.sort((a, b) => {
      const hb = trendingHotness(b, vel, limits) + (featured.has(b.id) ? 2 : 0);
      const ha = trendingHotness(a, vel, limits) + (featured.has(a.id) ? 2 : 0);
      return hb - ha;
    });
    mapped = mapped.slice(0, lim);
  } else if (modeNorm === 'for_you') {
    const ids = mapped.map((p) => p.id);
    const vel = await getVelocityMap(ids, sinceVel);
    const authorIds = [...new Set(mapped.map((p) => p.authorUserId))];
    const counts = await getAuthorPostCounts(authorIds);
    mapped.forEach((p) => {
      p._authorPostCount = counts.get(p.authorUserId) || 1;
    });
    mapped = mixForYouFeed(mapped, {
      lim,
      topicWeights,
      followingSet,
      userLang,
      velocityMap: vel,
      limits,
      blocklist,
      viewerRow: userRow,
    });
  } else if (modeNorm === 'latest' || modeNorm === 'circling') {
    mapped = mapped.slice(0, lim);
  } else {
    mapped = mapped.slice(0, lim);
  }

  if (modeNorm !== 'latest') {
    for (const p of mapped.slice(0, 12)) {
      await addSignal({ userId, postId: p.id, signalType: 'view', value: 0.15, meta: { mode: modeNorm } });
    }
    await recordUniqueViews(userId, mapped, userRow);
  }

  const items = mapped.map((p) => {
    const { _authorPostCount, ...rest } = p;
    void _authorPostCount;
    return rest;
  });

  return {
    items,
    nextCursor: items.length ? String(items[items.length - 1].createdAt) : null,
  };
}

async function toggleLike({ userId, postId }) {
  const existing = await one(`SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?`, [userId, postId]);
  if (existing) {
    await q(`DELETE FROM likes WHERE user_id = ? AND post_id = ?`, [userId, postId]);
    await addSignal({ userId, postId, signalType: 'skip', value: 0.25, meta: { unlike: true } });
    return { liked: false };
  }
  await q(`INSERT INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)`, [userId, postId, now()]);
  await addSignal({ userId, postId, signalType: 'like', value: 1 });
  const post = await one(`SELECT text, detected_topics_json FROM posts WHERE id = ?`, [postId]);
  const topics = safeJsonParse(post?.detected_topics_json, []);
  const t = topics[0] || dropsRecommendation.inferLegacyTopic(post?.text || '', null);
  await bumpInterest(userId, t, 0.18);
  return { liked: true };
}

async function toggleSave({ userId, postId }) {
  const existing = await one(`SELECT 1 FROM saved_posts WHERE user_id = ? AND post_id = ?`, [userId, postId]);
  if (existing) {
    await q(`DELETE FROM saved_posts WHERE user_id = ? AND post_id = ?`, [userId, postId]);
    return { saved: false };
  }
  await q(`INSERT INTO saved_posts (user_id, post_id, saved_at) VALUES (?, ?, ?)`, [userId, postId, now()]);
  await addSignal({ userId, postId, signalType: 'save', value: 1.1 });
  return { saved: true };
}

async function updateDrop({ userId, postId, text }) {
  const nextText = String(text || '').trim().slice(0, 5000);
  if (!nextText) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const post = await one(`SELECT id, author_user_id FROM posts WHERE id = ? LIMIT 1`, [postId]);
  if (!post) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(post.author_user_id || '') !== String(userId || '')) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(
    `UPDATE posts
     SET text = ?, original_text = ?, detected_topics_json = ?, updated_at = ?
     WHERE id = ?`,
    [nextText, nextText, JSON.stringify(dropsRecommendation.detectTopics(nextText)), now(), postId]
  );
  return { ok: true };
}

async function deleteDrop({ userId, postId }) {
  const post = await one(`SELECT id, author_user_id FROM posts WHERE id = ? LIMIT 1`, [postId]);
  if (!post) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(post.author_user_id || '') !== String(userId || '')) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(`DELETE FROM likes WHERE post_id = ?`, [postId]);
  await q(`DELETE FROM replies WHERE post_id = ?`, [postId]);
  await q(`DELETE FROM saved_posts WHERE post_id = ?`, [postId]);
  await q(`DELETE FROM feed_signals WHERE post_id = ?`, [postId]);
  await q(`DELETE FROM moderation_reports WHERE target_type = 'post' AND target_id = ?`, [postId]);
  await q(`DELETE FROM posts WHERE id = ?`, [postId]);
  return { ok: true };
}

async function addReply({ userId, postId, body, imageUrl }) {
  const safe = String(body || '').trim().slice(0, 240);
  const safeImageUrl = String(imageUrl || '').trim().slice(0, 2000);
  if (!safe && !safeImageUrl) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const finalBody = safe || '[image]';
  const id = newId();
  await q(`INSERT INTO replies (id, post_id, user_id, body, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?)`, [
    id,
    postId,
    userId,
    finalBody,
    safeImageUrl || null,
    now(),
  ]);
  await addSignal({ userId, postId, signalType: 'reply', value: 1.2 });
  return { replyId: id };
}

async function redrop({ userId, postId }) {
  await addSignal({ userId, postId, signalType: 'redrop', value: 1.4 });
  return { ok: true };
}

async function listReplies({ postId, limit = 80 }) {
  const lim = Math.max(1, Math.min(120, Number(limit) || 80));
  const rows = await many(
    `SELECT r.id,
            r.body,
            r.image_url,
            r.created_at,
            r.user_id,
            u.display_name,
            u.avatar_url
     FROM replies r
     JOIN users u ON u.id = r.user_id
     WHERE r.post_id = ?
     ORDER BY r.created_at ASC
     LIMIT ?`,
    [postId, lim]
  );
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    body: r.body,
    imageUrl: r.image_url || null,
    createdAt: Number(r.created_at || 0),
    authorName: r.display_name || 'Circle user',
    authorAvatarUrl: r.avatar_url || null,
  }));
}

async function toggleFollow({ userId, targetUserId }) {
  const target = String(targetUserId || '').trim();
  if (!target || target === userId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const existing = await one(
    `SELECT 1 FROM follows WHERE follower_user_id = ? AND target_user_id = ?`,
    [userId, target]
  );
  if (existing) {
    await q(`DELETE FROM follows WHERE follower_user_id = ? AND target_user_id = ?`, [userId, target]);
    return { following: false, circled: false };
  }
  await q(`INSERT INTO follows (follower_user_id, target_user_id, created_at) VALUES (?, ?, ?)`, [
    userId,
    target,
    now(),
  ]);
  return { following: true, circled: true };
}

async function reportDrop({ reporterUserId, postId, reasonCode, details }) {
  const allowed = new Set([
    'spam',
    'scam',
    'harassment',
    'explicit',
    'violence',
    'misinformation',
    'copyright',
    'other',
  ]);
  const code = allowed.has(String(reasonCode)) ? String(reasonCode) : 'other';
  const rid = newId();
  await q(
    `INSERT INTO moderation_reports (id, reporter_user_id, target_type, target_id, reason, reason_code, details, status, created_at)
     VALUES (?, ?, 'post', ?, ?, ?, ?, 'pending', ?)`,
    [rid, reporterUserId, postId, code, code, String(details || '').trim().slice(0, 2000), now()]
  );
  return { reportId: rid };
}

async function votePoll({ userId, postId, optionId }) {
  const opt = String(optionId || '').trim().slice(0, 64);
  if (!opt) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const post = await one(`SELECT post_type, payload_json FROM posts WHERE id = ? LIMIT 1`, [postId]);
  if (!post || post.post_type !== 'poll') {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const payload = safeJsonParse(post.payload_json, {});
  const ids = Array.isArray(payload.optionIds) ? payload.optionIds.map(String) : [];
  const opts = Array.isArray(payload.options) ? payload.options.map(String) : [];
  if (ids.length) {
    if (!ids.includes(opt)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (opts.length) {
    const m = /^opt_(\d+)$/.exec(opt);
    const idx = m ? Number(m[1]) : NaN;
    if (!Number.isFinite(idx) || idx < 0 || idx >= opts.length) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  }
  await q(
    `INSERT INTO drop_poll_votes (user_id, post_id, option_id, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, post_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = EXCLUDED.created_at`,
    [userId, postId, opt, now()]
  );
  return { ok: true };
}

async function listSuggestedCircles({ userId, limit = 4 }) {
  const lim = Math.max(1, Math.min(8, Number(limit) || 4));
  const rows = await many(
    `SELECT c.id, c.slug, c.title, c.member_count,
            EXISTS(
              SELECT 1 FROM chat_members cm WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
            ) AS is_member
     FROM circles c
     WHERE c.id <> 'main'
     ORDER BY c.member_count DESC, c.sort_order ASC
     LIMIT ?`,
    [userId, lim]
  );
  return rows.map((r) => ({
    circleId: r.id,
    slug: r.slug,
    title: r.title,
    memberCount: Number(r.member_count || 0),
    isMember: Boolean(r.is_member),
  }));
}

/**
 * Drops authored by `authorUserId` visible to `viewerUserId` (public + shared circle posts).
 */
async function listAuthorPostsForProfile({ viewerUserId, authorUserId, limit = 24 }) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 24));
  const author = String(authorUserId || '').trim();
  if (!author) return [];
  const self = String(viewerUserId || '').trim() === author;
  const visClause = self
    ? ''
    : `AND (
        p.visibility = 'public'
        OR EXISTS (
          SELECT 1 FROM chat_members cm
          WHERE cm.user_id = ?
            AND cm.chat_id = (SELECT chat_id FROM circles ci WHERE ci.id = p.circle_id LIMIT 1)
        )
      )`;
  const tailParams = self ? [author, lim] : [author, viewerUserId, lim];
  const rows = await many(
    `SELECT p.id,
            p.author_user_id,
            p.circle_id,
            p.visibility,
            p.text,
            p.original_text,
            p.image_url,
            p.video_url,
            p.language_code,
            p.translated_cache,
            p.moderation_state,
            p.visibility_score,
            p.created_at,
            p.post_type,
            p.payload_json,
            p.detected_topics_json,
            p.reach_state,
            p.view_count,
            p.ai_risk_score,
            p.video_duration_ms,
            u.display_name,
            u.avatar_url,
            c.slug AS circle_slug,
            c.title AS circle_title,
            COALESCE(l.like_count, 0)::bigint AS like_count,
            COALESCE(r.reply_count, 0)::bigint AS reply_count,
            COALESCE(rd.redrop_count, 0)::bigint AS redrop_count,
            EXISTS(SELECT 1 FROM likes ml WHERE ml.post_id = p.id AND ml.user_id = ?) AS liked_by_me,
            EXISTS(SELECT 1 FROM saved_posts sp WHERE sp.post_id = p.id AND sp.user_id = ?) AS saved_by_me,
            EXISTS(SELECT 1 FROM follows fo WHERE fo.follower_user_id = ? AND fo.target_user_id = p.author_user_id) AS author_followed_by_me
     FROM posts p
     LEFT JOIN users u ON u.id = p.author_user_id
     LEFT JOIN circles c ON c.id = p.circle_id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS like_count FROM likes GROUP BY post_id) l ON l.post_id = p.id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS reply_count FROM replies GROUP BY post_id) r ON r.post_id = p.id
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS redrop_count
       FROM feed_signals WHERE signal_type = 'redrop' GROUP BY post_id
     ) rd ON rd.post_id = p.id
     WHERE p.moderation_state <> 'blocked'
       AND p.reach_state <> 'frozen'
       AND p.author_user_id = ?
       ${visClause}
     ORDER BY p.created_at DESC
     LIMIT ?`,
    [viewerUserId, viewerUserId, viewerUserId, ...tailParams]
  );
  return rows.map((r) => mapRow(r));
}

module.exports = {
  seedDropsPosts,
  createDrop,
  buildCircleFeedFilter,
  listDropsFeed,
  toggleLike,
  toggleSave,
  updateDrop,
  deleteDrop,
  addReply,
  redrop,
  listReplies,
  toggleFollow,
  listSuggestedCircles,
  reportDrop,
  votePoll,
  normalizeFeedMode,
  getDropsLimits,
  listAuthorPostsForProfile,
  buildCircleFeedFilter,
};
