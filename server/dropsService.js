const crypto = require('crypto');
const { many, one, q } = require('./db');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function normalizeTopic(topic) {
  return String(topic || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
}

function inferTopic(text, circleSlug) {
  const slug = normalizeTopic(circleSlug) || 'general';
  const t = String(text || '').toLowerCase();
  if (t.includes('music') || t.includes('song')) return 'music';
  if (t.includes('game') || t.includes('gaming')) return 'gaming';
  if (t.includes('study') || t.includes('exam')) return 'study';
  if (t.includes('ai') || t.includes('agent')) return 'ai';
  if (t.includes('meme') || t.includes('funny')) return 'funny';
  if (t.includes('news') || t.includes('breaking')) return 'news';
  return slug;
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
        language_code, translated_cache, moderation_state, visibility_score, created_at
      ) VALUES (?, ?, ?, 'circle', ?, ?, NULL, 'en', '{}', 'ok', 1.0, ?)`,
      [
        newId(),
        (await one(`SELECT id FROM users ORDER BY created_at ASC LIMIT 1`))?.id || null,
        c.id,
        `What are you building in ${c.title} today?`,
        `What are you building in ${c.title} today?`,
        ts - Math.floor(Math.random() * 8 * 3_600_000),
      ]
    ).catch(() => {});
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
  const safe = normalizeTopic(topic) || 'general';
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

async function createDrop({ userId, text, imageUrl, videoUrl, circleId, visibility = 'circle', languageCode = 'en' }) {
  const safeTextRaw = String(text || '').trim().slice(0, 600);
  const safeImage = imageUrl ? String(imageUrl).trim().slice(0, 2048) : null;
  const safeVideo = videoUrl ? String(videoUrl).trim().slice(0, 2048) : null;
  const safeText = safeTextRaw || (safeVideo ? 'Video drop' : '');
  if (!safeText && !safeVideo) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const safeVisibility = visibility === 'public' ? 'public' : 'circle';
  const safeLang = String(languageCode || 'en').trim().slice(0, 12) || 'en';
  const spam = await detectSpamSignals({ userId, text: safeText });
  const id = newId();
  const chosenCircleId = circleId ? String(circleId).trim() : null;

  await q(
    `INSERT INTO posts (
      id, author_user_id, circle_id, visibility, text, original_text, image_url, video_url,
      language_code, translated_cache, moderation_state, visibility_score, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, ?)`,
    [
      id,
      userId,
      chosenCircleId || null,
      safeVisibility,
      safeText,
      safeTextRaw || safeText,
      safeImage,
      safeVideo,
      safeLang,
      spam.moderationState,
      spam.visibilityScore,
      now(),
    ]
  );
  const topic = inferTopic(safeText, null);
  await bumpInterest(userId, topic, 0.14);
  await addSignal({ userId, postId: id, signalType: 'reply', value: 0.5, meta: { created: true } });
  return id;
}

function computeScore(post, mode, topicWeights, followingSet) {
  const ageHours = Math.max(0, (now() - post.createdAt) / 3_600_000);
  const freshness = Math.max(0.06, 1 - ageHours / 72);
  const engagement = Math.min(1.8, (post.likeCount * 1.1 + post.replyCount * 1.4 + post.redropCount * 1.8) / 15);
  const quality = post.visibilityScore;
  const followedBoost = followingSet.has(post.authorUserId || '') ? 1.2 : 0.85;
  const interest = topicWeights.get(post.topic) || 0.35;
  if (mode === 'latest') {
    return post.createdAt;
  }
  if (mode === 'following') {
    return freshness * 0.28 + engagement * 0.2 + quality * 0.12 + followedBoost * 0.4;
  }
  return freshness * 0.22 + engagement * 0.26 + quality * 0.12 + interest * 0.24 + followedBoost * 0.16;
}

async function listDropsFeed({ userId, mode = 'for_you', topic = null, limit = 20, cursor = null }) {
  const lim = Math.min(40, Math.max(8, Number(limit) || 20));
  const whereCursor = cursor ? 'AND p.created_at < ?' : '';
  const topicNeedle = normalizeTopic(topic);
  const topicFilter = topicNeedle
    ? 'AND (COALESCE(c.slug, \'\') = ? OR LOWER(p.text) LIKE ?)'
    : '';
  const fetchLimit = Math.max(lim * 3, 40);
  const whereParams = [];
  if (cursor) whereParams.push(Number(cursor));
  if (topicNeedle) {
    whereParams.push(topicNeedle, `%${topicNeedle}%`);
  }
  whereParams.push(fetchLimit);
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
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS like_count FROM likes GROUP BY post_id
     ) l ON l.post_id = p.id
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS reply_count FROM replies GROUP BY post_id
     ) r ON r.post_id = p.id
     LEFT JOIN (
       SELECT post_id, COUNT(*)::bigint AS redrop_count
       FROM feed_signals
       WHERE signal_type = 'redrop'
       GROUP BY post_id
     ) rd ON rd.post_id = p.id
     WHERE p.moderation_state <> 'blocked'
       ${whereCursor}
       ${topicFilter}
     ORDER BY p.created_at DESC
     LIMIT ?`,
    [userId, userId, userId, ...whereParams]
  );

  const interests = await many(`SELECT topic, weight FROM user_interests WHERE user_id = ?`, [userId]);
  const topicWeights = new Map(interests.map((r) => [normalizeTopic(r.topic), Number(r.weight || 0.35)]));
  const follows = await many(`SELECT target_user_id FROM follows WHERE follower_user_id = ?`, [userId]);
  const followingSet = new Set(follows.map((r) => String(r.target_user_id)));

  const mapped = rows.map((r) => {
    const t = inferTopic(r.text, r.circle_slug);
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
      authorFollowedByMe: Boolean(r.author_followed_by_me),
      topic: t,
    };
  });
  const sorted = [...mapped]
    .sort((a, b) => computeScore(b, mode, topicWeights, followingSet) - computeScore(a, mode, topicWeights, followingSet))
    .slice(0, lim);
  if (mode !== 'latest') {
    for (const p of sorted.slice(0, 12)) {
      await addSignal({ userId, postId: p.id, signalType: 'view', value: 0.15, meta: { mode } });
    }
  }
  return {
    items: sorted,
    nextCursor: sorted.length ? String(sorted[sorted.length - 1].createdAt) : null,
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
  const post = await one(`SELECT text FROM posts WHERE id = ?`, [postId]);
  await bumpInterest(userId, inferTopic(post?.text || '', null), 0.18);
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

async function addReply({ userId, postId, body }) {
  const safe = String(body || '').trim().slice(0, 240);
  if (!safe) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const id = newId();
  await q(`INSERT INTO replies (id, post_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)`, [
    id,
    postId,
    userId,
    safe,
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
    return { following: false };
  }
  await q(`INSERT INTO follows (follower_user_id, target_user_id, created_at) VALUES (?, ?, ?)`, [
    userId,
    target,
    now(),
  ]);
  return { following: true };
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

module.exports = {
  seedDropsPosts,
  createDrop,
  listDropsFeed,
  toggleLike,
  toggleSave,
  addReply,
  redrop,
  listReplies,
  toggleFollow,
  listSuggestedCircles,
};
