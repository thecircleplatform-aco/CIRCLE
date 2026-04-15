const crypto = require('crypto');
const { many, one, q } = require('./db');
const analyticsService = require('./analyticsService');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

async function seedFeedPosts() {
  const row = await one('SELECT id FROM feed_posts LIMIT 1');
  if (row) return;
  const t = now();
  const defaults = [
    {
      title: 'AI builders are shipping daily',
      subtitle: 'Top Circle creators share how they prototype fast.',
      kind: 'video',
      media_url: null,
      circle_slug: 'ai',
      trend_score: 0.92,
    },
    {
      title: 'Global music drops this week',
      subtitle: 'Discover trending artist communities and fan rooms.',
      kind: 'post',
      media_url: null,
      circle_slug: 'music',
      trend_score: 0.81,
    },
    {
      title: 'Language swap challenge',
      subtitle: 'Practice with native speakers in new Circle rooms.',
      kind: 'post',
      media_url: null,
      circle_slug: 'languages',
      trend_score: 0.87,
    },
  ];
  for (const p of defaults) {
    await q(
      `INSERT INTO feed_posts (id, title, subtitle, kind, media_url, circle_slug, trend_score, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId(), p.title, p.subtitle, p.kind, p.media_url, p.circle_slug, p.trend_score, t]
    );
  }
}

async function createFeedPost({ authorUserId, title, subtitle, kind, mediaUrl, circleSlug }) {
  const safeTitle = typeof title === 'string' ? title.trim().slice(0, 140) : '';
  if (!safeTitle) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const safeSubtitle = typeof subtitle === 'string' ? subtitle.trim().slice(0, 240) : null;
  const safeKind = kind === 'video' ? 'video' : 'post';
  const safeMediaUrl = typeof mediaUrl === 'string' ? mediaUrl.trim().slice(0, 2048) : null;
  const safeSlug =
    typeof circleSlug === 'string' && circleSlug.trim().length > 0
      ? circleSlug.trim().slice(0, 64)
      : 'general';
  const id = newId();
  await q(
    `INSERT INTO feed_posts (
      id, author_user_id, title, subtitle, kind, media_url, circle_slug, trend_score, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, authorUserId, safeTitle, safeSubtitle, safeKind, safeMediaUrl, safeSlug, 0.5, now()]
  );
  return id;
}

function scoreRow(r, mode) {
  const freshnessHours = Math.max(0, (now() - Number(r.created_at || 0)) / 3_600_000);
  const freshness = Math.max(0, 1 - freshnessHours / 72);
  const trend = Number(r.trend_score || 0);
  const social = Number(r.social_proof_score || 0);
  const relevance = mode === 'following' ? Number(r.following_score || 0.4) : Number(r.relevance_score || 0.5);
  return 0.35 * relevance + 0.25 * social + 0.2 * freshness + 0.2 * trend;
}

async function listHomeFeed({ userId, mode = 'for_you', limit = 20 }) {
  const lim = Math.min(40, Math.max(1, Number(limit) || 20));
  const rows = await many(
    `SELECT id, title, subtitle, kind, media_url, circle_slug, trend_score,
            relevance_score, social_proof_score, following_score, created_at
     FROM feed_posts
     ORDER BY created_at DESC
     LIMIT ?`,
    [Math.max(lim * 2, 20)]
  );
  const mapped = rows
    .map((r) => ({
      id: r.id,
      title: r.title,
      subtitle: r.subtitle,
      kind: r.kind,
      mediaUrl: r.media_url,
      circleSlug: r.circle_slug,
      createdAt: Number(r.created_at || 0),
      score: scoreRow(r, mode),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, lim);

  await analyticsService.trackEvent({
    userId,
    eventName: 'home_feed_requested',
    payload: { mode, size: mapped.length },
  });

  return mapped;
}

module.exports = {
  seedFeedPosts,
  listHomeFeed,
  createFeedPost,
};
