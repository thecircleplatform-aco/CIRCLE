const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const dmPrefsService = require('./dmPrefsService');
const { buildDiscoverCircleSeeds, allDiscoverSlugs } = require('./data/exploreNetworkCatalog');

async function seedCircles() {
  await messageService.ensureDefaultChat();
  const now = Date.now();
  await q(
    `INSERT INTO circles (id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at)
     VALUES ('main', 'main', 'Circle Live', ?, 0, NULL, NULL, NULL, 0, ?)
     ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      title = EXCLUDED.title,
      chat_id = EXCLUDED.chat_id,
      sort_order = EXCLUDED.sort_order`,
    [messageService.DEFAULT_CHAT_ID, now]
  );

  /** Default discoverable circles (topic rooms). Keep in sync with prune below. */
  const seeds = buildDiscoverCircleSeeds();

  for (const s of seeds) {
    const chatId = `circle-${s.id}`;
    await q(
      `INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`,
      [chatId, s.title, now]
    );
    await q(
      `INSERT INTO circles (id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, 0, ?)
       ON CONFLICT (id) DO UPDATE SET
        slug = EXCLUDED.slug,
        title = EXCLUDED.title,
        chat_id = EXCLUDED.chat_id,
        sort_order = EXCLUDED.sort_order,
        rules_text = COALESCE(EXCLUDED.rules_text, circles.rules_text)`,
      [s.id, s.slug, s.title, chatId, s.sortOrder, s.rulesText || null, now]
    );
  }

  /**
   * Keep `circle-main` (the global `main` circle's chat) in the allow-list, otherwise the
   * CASCADE delete on chats drops the `main` circle row on every server restart and
   * `/api/voice-rooms/start` 404s with `not_found`.
   */
  const allowedTopicChatIds = [...seeds.map((s) => `circle-${s.id}`), messageService.DEFAULT_CHAT_ID];
  await q(
    `DELETE FROM chats
      WHERE id LIKE 'circle-%'
        AND id NOT IN (${allowedTopicChatIds.map(() => '?').join(',')})`,
    allowedTopicChatIds
  );

  const allowedFeedSlugs = ['main', 'general', 'aco', 'splshpro', 'friends', ...allDiscoverSlugs()];
  await q(
    `UPDATE feed_posts
        SET circle_slug = 'aco'
      WHERE circle_slug IS NOT NULL
        AND circle_slug NOT IN (${allowedFeedSlugs.map(() => '?').join(',')})`,
    allowedFeedSlugs
  );

  await syncAllCircleMemberCounts();

  try {
    const issued = await require('./circleRegistryService').seedCompanyCircleCertificates();
    const fresh = issued.filter((r) => !r.skipped);
    if (fresh.length) {
      console.log(
        `[seed-circles] company certificates issued: ${fresh.map((r) => r.slug).join(', ')}`
      );
    }
  } catch (e) {
    console.warn('[seed-circles] company certificate seed skipped:', e?.message || e);
  }
}

async function syncCircleMemberCount(chatId, circleId) {
  const countRow = await one(
    `SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?`,
    [chatId]
  );
  const n = Number(countRow?.c ?? 0);
  await q('UPDATE circles SET member_count = ? WHERE id = ?', [n, circleId]);
}

async function syncAllCircleMemberCounts() {
  const rows = await many('SELECT id, chat_id FROM circles', []);
  for (const r of rows) {
    await syncCircleMemberCount(r.chat_id, r.id);
  }
}

async function getCircleRow(circleIdRaw) {
  const key = String(circleIdRaw || '').trim();
  if (!key) return null;
  return one('SELECT * FROM circles WHERE id = ? OR slug = ? LIMIT 1', [key, key]);
}

/** Canonical `circles.id` member_count (after sync). */
async function getCircleMemberCount(circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) return 0;
  return Number(row.member_count || 0);
}

async function getCircleCanonicalId(circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  return row ? String(row.id) : null;
}

async function getCircleContext(circleIdRaw, userId) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const chatId = row.chat_id;
  const member = await messageService.isMember(userId, chatId);
  const adminRow = await one(
    `SELECT badge_label FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ? LIMIT 1`,
    [row.id, userId]
  );
  const countRow = await one(
    `SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?`,
    [chatId]
  );
  const memberCount = Number(countRow?.c ?? 0);
  const circleRegistryService = require('./circleRegistryService');
  let dossier = {};
  try {
    dossier = await circleRegistryService.getCircleDossierExtras(row.id);
  } catch (e) {
    if (e?.code !== 'NOT_FOUND') throw e;
  }
  return {
    circleId: row.id,
    slug: row.slug,
    chatId,
    title: row.title,
    memberCount,
    isMember: member,
    viewerIsAdmin: Boolean(adminRow),
    iconUrl: row.icon_url || null,
    bannerUrl: row.banner_url || null,
    rulesText: row.rules_text || null,
    ...dossier,
    isVerified: dossier.certificate?.status === 'approved',
  };
}

function mapDiscoverCircleRow(r) {
  return {
    circleId: r.id,
    slug: r.slug,
    title: r.title,
    chatId: r.chat_id,
    memberCount: Number(r.member_count || 0),
    lastActivityAt: Number(r.last_activity_at || 0),
    isMember: Boolean(r.is_member),
    unreadCount: Number(r.unread_count || 0),
    iconUrl: r.icon_url || null,
    bannerUrl: r.banner_url || null,
    rulesText: r.rules_text || null,
    isVerified: String(r.cert_status || '') === 'approved',
  };
}

async function fetchExplorePinnedCircles(userId, needle = '') {
  const { EXPLORE_PINNED_SLUGS } = require('./data/companyCircles');
  const n = String(needle || '').trim().toLowerCase();
  const certSql = `(
    SELECT cc.status FROM circle_certificates cc
     WHERE cc.circle_id = c.id AND cc.status = 'approved'
     ORDER BY cc.updated_at DESC
     LIMIT 1
  )`;
  const unreadSql = `
    CASE WHEN EXISTS (
      SELECT 1 FROM chat_members cm0
      WHERE cm0.chat_id = c.chat_id AND cm0.user_id = ?
    ) THEN (
      SELECT COUNT(*)::bigint FROM messages m2
      WHERE m2.chat_id = c.chat_id
        AND m2.deleted_at IS NULL
        AND m2.sender_id <> ?
        AND m2.created_at > COALESCE(
          (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
             FROM chat_members cm
            WHERE cm.chat_id = c.chat_id AND cm.user_id = ? LIMIT 1),
          0
        )
    ) ELSE 0 END AS unread_count`;
  const pinned = [];
  for (const slug of EXPLORE_PINNED_SLUGS) {
    const params = [userId, userId, userId, userId, slug];
    let sql = `SELECT c.*,
              EXISTS (
                SELECT 1 FROM chat_members cm
                WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
              ) AS is_member,
              COALESCE(MAX(m.created_at), c.created_at)::bigint AS last_activity_at,
              ${unreadSql},
              ${certSql} AS cert_status
         FROM circles c
         LEFT JOIN messages m
           ON m.chat_id = c.chat_id
          AND m.deleted_at IS NULL
        WHERE c.slug = ?`;
    if (n) {
      sql += ` AND (
              LOWER(c.title) LIKE ?
              OR LOWER(c.slug) LIKE ?
              OR LOWER(COALESCE(c.rules_text, '')) LIKE ?
            )`;
      params.push(`%${n}%`, `%${n}%`, `%${n}%`);
    }
    sql += ' GROUP BY c.id LIMIT 1';
    const row = await one(sql, params);
    if (row) pinned.push(mapDiscoverCircleRow(row));
  }
  return pinned;
}

function mergeExplorePinnedFirst(list, pinned) {
  if (!pinned.length) return list;
  const seen = new Set(pinned.map((c) => c.circleId));
  const rest = list.filter((c) => !seen.has(c.circleId));
  return [...pinned, ...rest];
}

async function listDiscoverCircles(userId, { limit = 10, search = '' } = {}) {
  const needle = String(search || '').trim().toLowerCase();
  const lim = Math.min(needle ? 100 : 50, Math.max(1, Number(limit) || 10));
  const certSql = `(
    SELECT cc.status FROM circle_certificates cc
     WHERE cc.circle_id = c.id AND cc.status = 'approved'
     ORDER BY cc.updated_at DESC
     LIMIT 1
  )`;
  const unreadSql = `
                CASE WHEN EXISTS (
                  SELECT 1 FROM chat_members cm0
                  WHERE cm0.chat_id = c.chat_id AND cm0.user_id = ?
                ) THEN (
                  SELECT COUNT(*)::bigint FROM messages m2
                  WHERE m2.chat_id = c.chat_id
                    AND m2.deleted_at IS NULL
                    AND m2.sender_id <> ?
                    AND m2.created_at > COALESCE(
                      (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                         FROM chat_members cm
                        WHERE cm.chat_id = c.chat_id AND cm.user_id = ? LIMIT 1),
                      0
                    )
                ) ELSE 0 END AS unread_count`;
  const rows = needle
    ? await many(
        `SELECT c.*,
                EXISTS (
                  SELECT 1 FROM chat_members cm
                  WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
                ) AS is_member,
                COALESCE(MAX(m.created_at), c.created_at)::bigint AS last_activity_at,
                ${unreadSql},
                ${certSql} AS cert_status
           FROM circles c
           LEFT JOIN messages m
             ON m.chat_id = c.chat_id
            AND m.deleted_at IS NULL
          WHERE c.id <> 'main'
            AND (
              LOWER(c.title) LIKE ?
              OR LOWER(c.slug) LIKE ?
              OR LOWER(COALESCE(c.rules_text, '')) LIKE ?
            )
          GROUP BY c.id
          ORDER BY COALESCE(MAX(m.created_at), c.created_at) DESC, c.member_count DESC, c.title ASC
          LIMIT ?`,
        [userId, userId, userId, userId, `%${needle}%`, `%${needle}%`, `%${needle}%`, lim]
      )
    : await many(
        `SELECT c.*,
                EXISTS (
                  SELECT 1 FROM chat_members cm
                  WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
                ) AS is_member,
                COALESCE(MAX(m.created_at), c.created_at)::bigint AS last_activity_at,
                ${unreadSql},
                ${certSql} AS cert_status
           FROM circles c
           LEFT JOIN messages m
             ON m.chat_id = c.chat_id
            AND m.deleted_at IS NULL
          WHERE c.id <> 'main'
          GROUP BY c.id
          ORDER BY COALESCE(MAX(m.created_at), c.created_at) DESC, c.member_count DESC, c.title ASC
          LIMIT ?`,
        [userId, userId, userId, userId, lim]
      );
  const list = rows.map((r) => mapDiscoverCircleRow(r));
  const pinned = await fetchExplorePinnedCircles(userId, needle);
  return mergeExplorePinnedFirst(list, pinned);
}

async function joinCircle(userId, circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (await messageService.isMember(userId, row.chat_id)) {
    return { ok: true, alreadyMember: true, chatId: row.chat_id };
  }
  await messageService.addMember(row.chat_id, userId);
  await syncCircleMemberCount(row.chat_id, row.id);
  return { ok: true, alreadyMember: false, chatId: row.chat_id };
}

async function leaveCircle(userId, circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const r = await q('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ? RETURNING chat_id', [
    row.chat_id,
    userId,
  ]);
  if (r.rowCount > 0) {
    await syncCircleMemberCount(row.chat_id, row.id);
  }
  return { ok: true };
}

async function listCircleReviews(circleIdRaw, { limit = 30 } = {}) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const rows = await many(
    `SELECT r.id, r.user_id, r.rating, r.body, r.created_at, r.updated_at, u.display_name
       FROM circle_reviews r
       JOIN users u ON u.id = r.user_id
      WHERE r.circle_id = ?
      ORDER BY r.created_at DESC
      LIMIT ?`,
    [row.id, lim]
  );
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    author: String(r.display_name || 'Circle user'),
    rating: Number(r.rating || 0),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || r.created_at || 0),
  }));
}

async function createCircleReview(userId, circleIdRaw, input) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const rating = Math.max(1, Math.min(5, Math.floor(Number(input?.rating) || 0)));
  const body = safeReviewBody(input?.body);
  if (!rating || !body) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const existing = await one(
    `SELECT id FROM circle_reviews WHERE circle_id = ? AND user_id = ? LIMIT 1`,
    [row.id, userId]
  );
  if (existing) {
    const err = new Error('ALREADY_EXISTS');
    err.code = 'ALREADY_EXISTS';
    throw err;
  }
  const id = `cr-${crypto.randomUUID()}`;
  const now = Date.now();
  await q(
    `INSERT INTO circle_reviews (id, circle_id, user_id, rating, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, row.id, userId, rating, body, now, now]
  );
  return { id, createdAt: now, updatedAt: now };
}

async function updateCircleReviewByAuthor(userId, circleIdRaw, reviewIdRaw, input) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const reviewId = String(reviewIdRaw || '').trim();
  if (!reviewId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const existing = await one(
    `SELECT id, user_id, circle_id FROM circle_reviews WHERE id = ? LIMIT 1`,
    [reviewId]
  );
  if (!existing || String(existing.circle_id) !== String(row.id)) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(existing.user_id) !== String(userId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const rating = Math.max(1, Math.min(5, Math.floor(Number(input?.rating) || 0)));
  const body = safeReviewBody(input?.body);
  if (!rating || !body) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const now = Date.now();
  await q(
    `UPDATE circle_reviews SET rating = ?, body = ?, updated_at = ? WHERE id = ?`,
    [rating, body, now, reviewId]
  );
  return { ok: true, id: reviewId, updatedAt: now };
}

async function deleteCircleReview(userId, circleIdRaw, reviewIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const reviewId = String(reviewIdRaw || '').trim();
  if (!reviewId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const existing = await one(
    `SELECT id, user_id, circle_id FROM circle_reviews WHERE id = ? LIMIT 1`,
    [reviewId]
  );
  if (!existing || String(existing.circle_id) !== String(row.id)) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(existing.user_id) !== String(userId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(`DELETE FROM circle_reviews WHERE id = ?`, [reviewId]);
  return { ok: true, id: reviewId };
}

async function listCircleComments(circleIdRaw, { limit = 50 } = {}) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const rows = await many(
    `SELECT c.id, c.user_id, c.body, c.created_at, u.display_name
       FROM circle_comments c
       JOIN users u ON u.id = c.user_id
      WHERE c.circle_id = ?
      ORDER BY c.created_at DESC
      LIMIT ?`,
    [row.id, lim]
  );
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    author: String(r.display_name || 'Circle user'),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
  }));
}

async function createCircleComment(userId, circleIdRaw, input) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const body = String(input?.body || '').trim();
  if (!body) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const id = `cc-${crypto.randomUUID()}`;
  const createdAt = Date.now();
  await q(
    `INSERT INTO circle_comments (id, circle_id, user_id, body, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, row.id, userId, body.slice(0, 1200), createdAt]
  );
  return { id, createdAt };
}

async function listUserProfileReviews(viewerUserId, targetUserIdRaw, { limit = 20, offset = 0 } = {}) {
  const targetUserId = String(targetUserIdRaw || '').trim();
  if (!targetUserId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await getUserPublicProfile(viewerUserId, targetUserId);
  const lim = Math.max(1, Math.min(100, Number(limit) || 20));
  const off = Math.max(0, Number(offset) || 0);
  const rows = await many(
    `SELECT r.id, r.reviewer_user_id, r.rating, r.body, r.created_at, r.updated_at, u.display_name
       FROM user_profile_reviews r
       JOIN users u ON u.id = r.reviewer_user_id
      WHERE r.target_user_id = ?
        AND r.moderation_state = 'visible'
      ORDER BY r.created_at DESC
      LIMIT ?
      OFFSET ?`,
    [targetUserId, lim, off]
  );
  return rows.map((r) => ({
    id: String(r.id),
    reviewerUserId: String(r.reviewer_user_id),
    reviewerDisplayName: String(r.display_name || 'Circle user'),
    rating: Number(r.rating || 0),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || r.created_at || 0),
  }));
}

async function updateUserProfileReviewByAuthor(reviewerUserId, targetUserIdRaw, reviewIdRaw, input) {
  const targetUserId = String(targetUserIdRaw || '').trim();
  const reviewId = String(reviewIdRaw || '').trim();
  if (!targetUserId || !reviewId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const row = await one(
    `SELECT id, target_user_id, reviewer_user_id
       FROM user_profile_reviews
      WHERE id = ?`,
    [reviewId]
  );
  if (!row || String(row.target_user_id) !== targetUserId) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.reviewer_user_id) !== String(reviewerUserId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const rating = Math.max(1, Math.min(5, Math.floor(Number(input?.rating) || 0)));
  const body = safeReviewBody(input?.body);
  if (!rating || !body) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const now = Date.now();
  await q(
    `UPDATE user_profile_reviews
        SET rating = ?,
            body = ?,
            moderation_state = 'visible',
            updated_at = ?
      WHERE id = ?`,
    [rating, body, now, reviewId]
  );
  return { ok: true, id: reviewId, targetUserId, rating, body, updatedAt: now };
}

async function deleteUserProfileReview(actorUserId, targetUserIdRaw, reviewIdRaw) {
  const targetUserId = String(targetUserIdRaw || '').trim();
  const reviewId = String(reviewIdRaw || '').trim();
  if (!targetUserId || !reviewId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const row = await one(
    `SELECT id, target_user_id, reviewer_user_id
       FROM user_profile_reviews
      WHERE id = ?`,
    [reviewId]
  );
  if (!row || String(row.target_user_id) !== targetUserId) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const actor = String(actorUserId);
  const isAuthor = String(row.reviewer_user_id) === actor;
  const isProfileOwner = String(row.target_user_id) === actor;
  if (!isAuthor && !isProfileOwner) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(`DELETE FROM user_profile_reviews WHERE id = ?`, [reviewId]);
  return { ok: true, id: reviewId };
}

async function createOrUpdateUserProfileReview(reviewerUserId, targetUserIdRaw, input) {
  const targetUserId = String(targetUserIdRaw || '').trim();
  if (!targetUserId || reviewerUserId === targetUserId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const target = await one(
    `SELECT id, account_status
       FROM users
      WHERE id = ?`,
    [targetUserId]
  );
  if (!target || String(target.account_status || 'active').toLowerCase() === 'suspended') {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (await blockedEitherWay(reviewerUserId, targetUserId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const rating = Math.max(1, Math.min(5, Math.floor(Number(input?.rating) || 0)));
  const body = safeReviewBody(input?.body);
  if (!rating || !body) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const existing = await one(
    `SELECT id, created_at, updated_at
       FROM user_profile_reviews
      WHERE target_user_id = ?
        AND reviewer_user_id = ?
      LIMIT 1`,
    [targetUserId, reviewerUserId]
  );
  const now = Date.now();
  if (existing && now - Number(existing.updated_at || 0) < 3000) {
    const err = new Error('RATE_LIMIT');
    err.code = 'RATE_LIMIT';
    throw err;
  }
  const id = existing?.id ? String(existing.id) : `upr-${crypto.randomUUID()}`;
  const createdAt = existing ? Number(existing.created_at || now) : now;
  if (existing) {
    await q(
      `UPDATE user_profile_reviews
          SET rating = ?,
              body = ?,
              moderation_state = 'visible',
              updated_at = ?
        WHERE id = ?`,
      [rating, body, now, id]
    );
  } else {
    await q(
      `INSERT INTO user_profile_reviews (id, target_user_id, reviewer_user_id, rating, body, moderation_state, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'visible', ?, ?)`,
      [id, targetUserId, reviewerUserId, rating, body, now, now]
    );
  }
  return { ok: true, id, targetUserId, rating, body, createdAt: existing ? createdAt : now, updatedAt: now };
}

async function openOrCreateDm(userId, peerUserIdRaw) {
  const peer = String(peerUserIdRaw || '').trim();
  if (!peer || peer === userId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  const officialBroadcastService = require('./officialBroadcastService');
  if (
    peer === officialBroadcastService.CIRCLE_OFFICIAL_USER_ID &&
    userId !== officialBroadcastService.CIRCLE_OFFICIAL_USER_ID
  ) {
    const err = new Error('READ_ONLY_OFFICIAL');
    err.code = 'READ_ONLY_OFFICIAL';
    throw err;
  }
  const peerRow = await one('SELECT id, display_name, avatar_url, gender, country FROM users WHERE id = ?', [
    peer,
  ]);
  if (!peerRow) {
    const err = new Error('PEER_NOT_FOUND');
    err.code = 'PEER_NOT_FOUND';
    throw err;
  }
  if (await blockedEitherWay(userId, peer)) {
    const err = new Error('USER_BLOCKED');
    err.code = 'USER_BLOCKED';
    throw err;
  }
  const [a, b] = userId < peer ? [userId, peer] : [peer, userId];
  const existing = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [a, b]);
  const name =
    typeof peerRow.display_name === 'string' && peerRow.display_name.trim()
      ? peerRow.display_name.trim().slice(0, 64)
      : 'Circle user';
  const peerCountryRaw = peerRow.country != null ? String(peerRow.country).trim() : '';
  const peerCountry = peerCountryRaw ? peerCountryRaw.slice(0, 96) : null;

  if (existing) {
    const dmPrefs = await dmPrefsService.getSummaryForViewer(existing.chat_id, userId);
    return {
      chatId: existing.chat_id,
      peerUserId: peer,
      peerDisplayName: name,
      peerAvatarUrl: peerRow.avatar_url || null,
      peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
      peerCountry,
      isSecret: dmPrefs.isSecret,
      dmPrefs,
    };
  }
  const chatId = `dm-${crypto.randomUUID()}`;
  const t = Date.now();
  try {
    await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, 'Direct', t]);
    await q(
      'INSERT INTO private_chats (chat_id, user1_id, user2_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [chatId, a, b, t, t]
    );
  } catch (e) {
    if (e && e.code === '23505') {
      const again = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [a, b]);
      if (again) {
        await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
        const dmPrefsA = await dmPrefsService.getSummaryForViewer(again.chat_id, userId);
        return {
          chatId: again.chat_id,
          peerUserId: peer,
          peerDisplayName: name,
          peerAvatarUrl: peerRow.avatar_url || null,
          peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
          peerCountry,
          isSecret: dmPrefsA.isSecret,
          dmPrefs: dmPrefsA,
        };
      }
    }
    await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
    throw e;
  }
  await messageService.addMember(chatId, a);
  await messageService.addMember(chatId, b);
  const dmPrefsN = await dmPrefsService.getSummaryForViewer(chatId, userId);
  return {
    chatId,
    peerUserId: peer,
    peerDisplayName: name,
    peerAvatarUrl: peerRow.avatar_url || null,
    peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
    peerCountry,
    isSecret: dmPrefsN.isSecret,
    dmPrefs: dmPrefsN,
  };
}

async function isAdminActor(userId) {
  const row = await one(
    `SELECT 1 AS ok FROM user_roles WHERE user_id = ? AND role IN ('admin', 'superadmin') LIMIT 1`,
    [userId]
  );
  return Boolean(row);
}

async function openOrCreateSupportThread(actorUserId, targetUserIdRaw) {
  const targetRaw = String(targetUserIdRaw || '').trim();
  const targetUserId =
    targetRaw.toLowerCase() === 'me' || targetRaw.toLowerCase() === 'self' ? actorUserId : targetRaw;
  if (!targetUserId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  const targetUser = await one(
    'SELECT id, display_name, avatar_url, gender, country FROM users WHERE id = ? LIMIT 1',
    [targetUserId]
  );
  if (!targetUser) {
    const err = new Error('PEER_NOT_FOUND');
    err.code = 'PEER_NOT_FOUND';
    throw err;
  }
  const actorIsAdmin = await isAdminActor(actorUserId);
  if (!actorIsAdmin && actorUserId !== targetUserId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const existing = await one('SELECT chat_id FROM support_threads WHERE user_id = ? LIMIT 1', [targetUserId]);
  if (existing?.chat_id) {
    await messageService.addMember(existing.chat_id, targetUserId);
    await messageService.addMember(existing.chat_id, actorUserId);
    return {
      chatId: String(existing.chat_id),
      peerUserId: `support:${targetUserId}`,
      peerDisplayName: 'Support',
      peerAvatarUrl: null,
      peerGender: 'other',
      peerCountry: null,
      isSupportThread: true,
      supportTargetUserId: targetUserId,
    };
  }
  const chatId = `support-${crypto.randomUUID()}`;
  const t = Date.now();
  try {
    await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, 'Support', t]);
    await q(
      'INSERT INTO support_threads (chat_id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)',
      [chatId, targetUserId, t, t]
    );
  } catch (e) {
    if (e && e.code === '23505') {
      const again = await one('SELECT chat_id FROM support_threads WHERE user_id = ? LIMIT 1', [targetUserId]);
      if (again?.chat_id) {
        await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
        await messageService.addMember(again.chat_id, targetUserId);
        await messageService.addMember(again.chat_id, actorUserId);
        return {
          chatId: String(again.chat_id),
          peerUserId: `support:${targetUserId}`,
          peerDisplayName: 'Support',
          peerAvatarUrl: null,
          peerGender: 'other',
          peerCountry: null,
          isSupportThread: true,
          supportTargetUserId: targetUserId,
        };
      }
    }
    await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
    throw e;
  }
  await messageService.addMember(chatId, targetUserId);
  await messageService.addMember(chatId, actorUserId);
  return {
    chatId,
    peerUserId: `support:${targetUserId}`,
    peerDisplayName: 'Support',
    peerAvatarUrl: null,
    peerGender: 'other',
    peerCountry: null,
    isSupportThread: true,
    supportTargetUserId: targetUserId,
  };
}

async function lookupUserByCircleId(circleIdRaw) {
  const raw = String(circleIdRaw || '').trim();
  if (!raw) return null;
  return one(
    `SELECT id, display_name, avatar_url, circle_id, gender
       FROM users
      WHERE circle_id IS NOT NULL
        AND UPPER(TRIM(circle_id)) = UPPER(?)
        AND NOT EXISTS (
          SELECT 1 FROM user_roles ur
          WHERE ur.user_id = users.id AND ur.role IN ('admin', 'superadmin')
        )`,
    [raw]
  );
}

/** Normalize profile CSV-ish text into unique tokens (interests / languages). */
function discoverProfileTokens(raw) {
  const parts = String(raw || '')
    .split(/[,;\n|/]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2 && s.length <= 72);
  return [...new Set(parts)];
}

function discoverScoreRowForViewer(row, viewerInterestTok, viewerLangTok, viewerCountryNorm, viewerTransLang) {
  let score = 0;
  const interestsHay = String(row.profile_interests || '').toLowerCase();
  let interestHits = 0;
  const interestCap = 110;
  for (const tok of viewerInterestTok) {
    if (tok.length < 2) continue;
    if (!interestsHay.includes(tok)) continue;
    interestHits += 22;
    if (interestHits >= interestCap) {
      interestHits = interestCap;
      break;
    }
  }
  score += interestHits;

  const langHay = `${String(row.translation_lang || '').toLowerCase()}\n${String(row.profile_languages || '').toLowerCase()}`;
  let langHits = 0;
  const langCap = 80;
  for (const tok of viewerLangTok) {
    if (tok.length < 2) continue;
    if (!langHay.includes(tok)) continue;
    langHits += 16;
    if (langHits >= langCap) {
      langHits = langCap;
      break;
    }
  }
  score += langHits;

  const rowCountry = String(row.country || '')
    .trim()
    .toLowerCase();
  if (viewerCountryNorm && rowCountry && rowCountry === viewerCountryNorm) {
    score += 40;
  }

  const rowTl = String(row.translation_lang || '')
    .trim()
    .toLowerCase();
  if (viewerTransLang && rowTl && rowTl === viewerTransLang) {
    score += 32;
    // Shared translation prefs (same field as inbox / Drops FTT-style translation tier).
    score += 10;
  }

  const reviewCount = Number(row.review_count || 0);
  const avgRating = Number(row.avg_rating || 0);
  if (reviewCount > 0 && avgRating > 0) {
    score += Math.round(avgRating * 14);
    score += Math.min(36, reviewCount * 6);
    if (reviewCount >= 3 && avgRating >= 4.2) score += 42;
    else if (reviewCount >= 2 && avgRating >= 4.0) score += 22;
    if (reviewCount >= 3 && avgRating < 2.5) score -= 30;
  }

  return score;
}

async function listDiscoverableUsersForDm(
  currentUserId,
  { limit = 30, search = '', country = '', gender = '', language = '' } = {}
) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const needle = String(search || '').trim().toLowerCase();
  const filterCountry = String(country || '').trim().toLowerCase();
  const filterGender = String(gender || '').trim().toLowerCase();
  const filterLanguage = String(language || '').trim().toLowerCase();

  const viewer = await one(
    `SELECT country, gender, translation_lang, profile_interests, profile_languages
       FROM users WHERE id = ? LIMIT 1`,
    [currentUserId]
  );

  const viewerInterestTok = discoverProfileTokens(viewer?.profile_interests).slice(0, 48);
  const viewerTransLangRaw = viewer?.translation_lang ? String(viewer.translation_lang).trim().toLowerCase() : '';
  const viewerLangTok = [
    ...new Set([
      ...(viewerTransLangRaw.length >= 2 ? [viewerTransLangRaw] : []),
      ...discoverProfileTokens(viewer?.profile_languages),
    ]),
  ].slice(0, 32);
  const viewerCountryNorm = viewer?.country ? String(viewer.country).trim().toLowerCase() : '';

  const params = [currentUserId, currentUserId, currentUserId];
  let visibilityFilters = '';

  if (filterCountry) {
    params.push(filterCountry);
    visibilityFilters += ` AND LOWER(TRIM(COALESCE(u.country,''))) = ?`;
  }
  if (filterGender) {
    params.push(filterGender);
    visibilityFilters += ` AND LOWER(TRIM(COALESCE(u.gender,''))) = ?`;
  }
  if (filterLanguage) {
    params.push(filterLanguage);
    params.push(`%${filterLanguage}%`);
    visibilityFilters += ` AND (
      LOWER(TRIM(COALESCE(u.translation_lang,''))) = ?
      OR LOWER(COALESCE(u.profile_languages,'')) LIKE ?
    )`;
  }

  let searchSql = '';
  if (needle) {
    const like = `%${needle}%`;
    for (let i = 0; i < 6; i += 1) params.push(like);
    searchSql = ` AND (
        LOWER(COALESCE(u.display_name, '')) LIKE ?
        OR LOWER(COALESCE(u.circle_id, '')) LIKE ?
        OR LOWER(COALESCE(u.profile_interests, '')) LIKE ?
        OR LOWER(COALESCE(u.profile_languages, '')) LIKE ?
        OR LOWER(COALESCE(u.country, '')) LIKE ?
        OR LOWER(COALESCE(u.bio, '')) LIKE ?
      )`;
  }

  const fetchCap = needle
    ? Math.min(160, Math.max(lim * 4, lim + 40))
    : Math.min(120, Math.max(lim * 4, lim + 40));
  params.push(fetchCap);

  const sql = `SELECT u.id,
        u.display_name,
        u.avatar_url,
        u.circle_id,
        u.gender,
        u.bio,
        u.profile_interests,
        u.profile_languages,
        u.country,
        u.translation_lang,
        u.last_profile_active_at,
        u.created_at,
        u.age,
        COALESCE(rv.review_count, 0) AS review_count,
        COALESCE(rv.avg_rating, 0) AS avg_rating,
        CASE WHEN EXISTS (
          SELECT 1 FROM follows fw
           WHERE fw.follower_user_id = ?
             AND fw.target_user_id = u.id
        ) THEN 1 ELSE 0 END AS is_following
       FROM users u
       LEFT JOIN (
         SELECT target_user_id,
                COUNT(*)::bigint AS review_count,
                COALESCE(AVG(rating), 0)::double precision AS avg_rating
           FROM user_profile_reviews
          WHERE moderation_state = 'visible'
          GROUP BY target_user_id
       ) rv ON rv.target_user_id = u.id
      WHERE u.id <> ?
        AND u.circle_id IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM user_roles ur
           WHERE ur.user_id = u.id AND ur.role IN ('admin', 'superadmin')
        )
        AND COALESCE(u.profile_visibility, 'everyone') <> 'nobody'
        AND (
          COALESCE(u.profile_visibility, 'everyone') = 'everyone'
          OR (
            COALESCE(u.profile_visibility, 'everyone') = 'followers'
            AND EXISTS (
              SELECT 1
                FROM follows f
               WHERE f.follower_user_id = ?
                 AND f.target_user_id = u.id
            )
          )
        )
        ${visibilityFilters}
        ${searchSql}
      ORDER BY LOWER(COALESCE(NULLIF(TRIM(u.display_name), ''), u.circle_id)) ASC
      LIMIT ?`;

  const rows = await many(sql, params);

  const sorted = [...rows].sort((a, b) => {
    const sa = discoverScoreRowForViewer(
      a,
      viewerInterestTok,
      viewerLangTok,
      viewerCountryNorm,
      viewerTransLangRaw
    );
    const sb = discoverScoreRowForViewer(
      b,
      viewerInterestTok,
      viewerLangTok,
      viewerCountryNorm,
      viewerTransLangRaw
    );
    if (sb !== sa) return sb - sa;
    const na = String(a.display_name || '')
      .trim()
      .toLowerCase();
    const nb = String(b.display_name || '')
      .trim()
      .toLowerCase();
    return na.localeCompare(nb, undefined, { sensitivity: 'base' });
  });

  const dayMs = 86400000;
  const now = Date.now();

  return sorted.slice(0, lim).map((r) => {
    const lastAt = Number(r.last_profile_active_at || 0);
    const activeToday = lastAt > 0 && now - lastAt < dayMs;
    const interests = discoverProfileTokens(r.profile_interests).slice(0, 10);
    let bio = typeof r.bio === 'string' ? r.bio.trim() : '';
    if (bio.length > 280) bio = `${bio.slice(0, 279)}…`;
    const createdAt = Number(r.created_at || 0) || 0;
    const nativeLang =
      r.translation_lang && String(r.translation_lang).trim()
        ? String(r.translation_lang).trim().toLowerCase()
        : null;
    const langTokens = discoverProfileTokens(r.profile_languages);
    let learningLang = null;
    for (const tok of langTokens) {
      if (nativeLang && tok === nativeLang) continue;
      learningLang = tok.slice(0, 12);
      break;
    }
    const ageRaw = Number(r.age);
    const age =
      Number.isFinite(ageRaw) && ageRaw >= 13 && ageRaw <= 120 ? Math.floor(ageRaw) : null;
    return {
      peerUserId: String(r.id),
      displayName:
        typeof r.display_name === 'string' && r.display_name.trim()
          ? r.display_name.trim().slice(0, 64)
          : 'Circle user',
      circleId: String(r.circle_id || '').trim(),
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
      gender: String(r.gender || 'other').trim().toLowerCase(),
      bio: bio || null,
      interests,
      country: r.country && String(r.country).trim() ? String(r.country).trim() : null,
      translationLang: nativeLang,
      profileLanguages:
        r.profile_languages && String(r.profile_languages).trim()
          ? String(r.profile_languages).trim().slice(0, 160)
          : null,
      activeToday,
      lastActiveAt: lastAt > 0 ? lastAt : null,
      createdAt,
      isFollowing: Boolean(Number(r.is_following)),
      reviewCount: Number(r.review_count || 0),
      avgProfileRating: Number(r.review_count || 0) > 0 ? Number(r.avg_rating || 0) : null,
      age,
      nativeLang,
      learningLang,
    };
  });
}

/**
 * Send a wave (👋) into an existing or new DM thread. One wave per peer per 24h.
 */
async function waveDiscoverUserDm(viewerUserId, peerUserIdRaw) {
  const peerId = String(peerUserIdRaw || '').trim();
  if (!peerId || peerId === viewerUserId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  const open = await openOrCreateDm(viewerUserId, peerId);
  const dayMs = 86400000;
  const now = Date.now();
  const recent = await one(
    `SELECT sent_at FROM user_dm_waves
      WHERE sender_user_id = ? AND target_user_id = ?
      LIMIT 1`,
    [viewerUserId, peerId]
  );
  if (recent && now - Number(recent.sent_at || 0) < dayMs) {
    const err = new Error('WAVE_RATE_LIMIT');
    err.code = 'WAVE_RATE_LIMIT';
    err.chatId = open.chatId;
    err.peerUserId = peerId;
    throw err;
  }
  await q(
    `INSERT INTO user_dm_waves (sender_user_id, target_user_id, sent_at)
     VALUES (?, ?, ?)
     ON CONFLICT (sender_user_id, target_user_id) DO UPDATE SET sent_at = excluded.sent_at`,
    [viewerUserId, peerId, now]
  );
  const messageService = require('./messageService');
  await messageService.createMessage({
    chatId: open.chatId,
    senderId: viewerUserId,
    body: { type: 'text', text: '👋' },
  });
  return { chatId: open.chatId, peerUserId: peerId, messageSent: true };
}

function parseProfilePrivacyJson(raw) {
  try {
    const o = JSON.parse(String(raw || '{}'));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch {
    return {};
  }
}

const FIELD_PRIV_LEVELS = new Set(['public', 'circles', 'connections', 'private']);

function fieldPriv(privObj, key, def = 'public') {
  const v = String(privObj[key] || def).toLowerCase();
  return FIELD_PRIV_LEVELS.has(v) ? v : def;
}

async function sharesAnyCircleWith(userA, userB) {
  const r = await one(
    `SELECT 1 AS ok
       FROM chat_members cm1
       JOIN chat_members cm2 ON cm1.chat_id = cm2.chat_id
       JOIN circles c ON c.chat_id = cm1.chat_id
      WHERE cm1.user_id = ? AND cm2.user_id = ?
      LIMIT 1`,
    [userA, userB]
  );
  return Boolean(r);
}

async function isMutualFollowers(a, b) {
  const r = await one(
    `SELECT 1 AS ok
       FROM follows f1
       JOIN follows f2
         ON f1.follower_user_id = ? AND f1.target_user_id = ?
        AND f2.follower_user_id = ? AND f2.target_user_id = ?
      LIMIT 1`,
    [a, b, b, a]
  );
  return Boolean(r);
}

async function blockedEitherWay(a, b) {
  const r = await one(
    `SELECT 1 FROM blocked_users
      WHERE (blocker_user_id = ? AND blocked_user_id = ?)
         OR (blocker_user_id = ? AND blocked_user_id = ?)
      LIMIT 1`,
    [a, b, b, a]
  );
  return Boolean(r);
}

function canShowFieldLevel(level, { isSelf, sharedCircle, mutual }) {
  if (isSelf) return true;
  if (level === 'private') return false;
  if (level === 'public') return true;
  if (level === 'circles') return Boolean(sharedCircle);
  if (level === 'connections') return Boolean(mutual);
  return true;
}

const REVIEW_BLOCKLIST = ['scam', 'fraud', 'hate', 'idiot', 'stupid'];

function safeReviewBody(input) {
  const body = String(input || '').replace(/\s+/g, ' ').trim();
  if (!body || body.length < 6) return '';
  const low = body.toLowerCase();
  if (REVIEW_BLOCKLIST.some((term) => low.includes(term))) return '';
  return body.slice(0, 280);
}

async function computeActivityBars(targetUserId, days = 7) {
  const total = Math.max(1, Math.min(30, Number(days) || 7));
  const dayMs = 86400000;
  const endToday = new Date();
  endToday.setHours(23, 59, 59, 999);
  const endTs = endToday.getTime();
  const bars = [];
  for (let i = total - 1; i >= 0; i -= 1) {
    const dayEnd = endTs - i * dayMs;
    bars.push({
      dayStart: dayEnd - dayMs + 1,
      posts: 0,
      messages: 0,
      voiceJoins: 0,
    });
  }
  const rangeStart = bars[0].dayStart;

  const bucketTimestamps = (rows, field) => {
    for (const row of rows) {
      const t = Number(row.ts ?? 0);
      if (t < rangeStart || t > endTs) continue;
      const idx = Math.floor((t - rangeStart) / dayMs);
      if (idx >= 0 && idx < bars.length) bars[idx][field] += 1;
    }
  };

  const [postRows, messageRows, voiceRows] = await Promise.all([
    many(
      `SELECT created_at AS ts
         FROM posts
        WHERE author_user_id = ?
          AND moderation_state <> 'blocked'
          AND created_at >= ?
          AND created_at <= ?`,
      [targetUserId, rangeStart, endTs]
    ),
    many(
      `SELECT created_at AS ts
         FROM messages
        WHERE sender_id = ?
          AND (deleted_at IS NULL OR deleted_at = 0)
          AND created_at >= ?
          AND created_at <= ?`,
      [targetUserId, rangeStart, endTs]
    ),
    many(
      `SELECT joined_at AS ts
         FROM voice_room_participants
        WHERE user_id = ?
          AND joined_at >= ?
          AND joined_at <= ?`,
      [targetUserId, rangeStart, endTs]
    ),
  ]);

  bucketTimestamps(postRows, 'posts');
  bucketTimestamps(messageRows, 'messages');
  bucketTimestamps(voiceRows, 'voiceJoins');
  return bars;
}

function derivePersonaFromSignals({ posts, messages, voiceJoins, reviewsAvg, reviewCount }) {
  const labels = [];
  if (messages >= 35) labels.push('social');
  if (voiceJoins >= 8) labels.push('speaker');
  if (posts >= 10) labels.push('creator');
  if (reviewCount >= 3 && reviewsAvg >= 4.2) labels.push('trusted');
  if (!labels.length) labels.push('low-key');
  const confidence = Math.min(0.98, 0.45 + Math.min(0.45, (posts + messages + voiceJoins) / 200));
  return { labels, confidence };
}

function buildAiSuggestions({ posts, messages, voiceJoins, activeDays, reviewsAvg, reviewCount }) {
  const out = [];
  if (activeDays >= 5) out.push('Consistently active this week across profile-visible activity.');
  if (messages > posts * 2) out.push('Leans toward conversation and replies more than posting.');
  if (voiceJoins >= 5) out.push('Frequently joins voice rooms and live discussions.');
  if (reviewCount >= 3 && reviewsAvg >= 4.2) out.push('Community reviews trend positive and stable.');
  if (!out.length) out.push('Low activity signal this week; profile pattern is still forming.');
  return out.slice(0, 3);
}

async function buildStatusInsights(targetUserId, activity) {
  const [bars7, bars30, reviewsAgg, recentReviewsRows] = await Promise.all([
    computeActivityBars(targetUserId, 7),
    computeActivityBars(targetUserId, 30),
    one(
      `SELECT
         COUNT(*)::bigint AS review_count,
         COALESCE(AVG(rating), 0)::double precision AS avg_rating
       FROM user_profile_reviews
      WHERE target_user_id = ?
        AND moderation_state = 'visible'`,
      [targetUserId]
    ),
    many(
      `SELECT r.id, r.reviewer_user_id, r.rating, r.body, r.created_at, r.updated_at, u.display_name
         FROM user_profile_reviews r
         JOIN users u ON u.id = r.reviewer_user_id
        WHERE r.target_user_id = ?
          AND r.moderation_state = 'visible'
        ORDER BY r.created_at DESC
        LIMIT 6`,
      [targetUserId]
    ),
  ]);
  const reviewCount = Number(reviewsAgg?.review_count || 0);
  const avgRating = Number(reviewsAgg?.avg_rating || 0);
  const posts = bars30.reduce((sum, d) => sum + Number(d.posts || 0), 0);
  const messages = bars30.reduce((sum, d) => sum + Number(d.messages || 0), 0);
  const voiceJoins = bars30.reduce((sum, d) => sum + Number(d.voiceJoins || 0), 0);
  const activeDays = bars7.reduce(
    (sum, d) => sum + (Number(d.posts || 0) + Number(d.messages || 0) + Number(d.voiceJoins || 0) > 0 ? 1 : 0),
    0
  );
  const persona = derivePersonaFromSignals({ posts, messages, voiceJoins, reviewsAvg: avgRating, reviewCount });
  const activityScore = Math.min(100, Math.round((posts * 3 + messages + voiceJoins * 4) / 2));
  const reviewScore = reviewCount > 0 ? Math.round((avgRating / 5) * 100) : 0;
  const consistencyScore = Math.min(100, Math.round((activeDays / 7) * 100));
  const composite =
    reviewCount > 0 || posts + messages + voiceJoins > 0
      ? Math.round(activityScore * 0.45 + reviewScore * 0.35 + consistencyScore * 0.2)
      : 0;
  const aiSuggestions = buildAiSuggestions({ posts, messages, voiceJoins, activeDays, reviewsAvg: avgRating, reviewCount });
  return {
    activityGraph: {
      bars7,
      bars30,
    },
    persona,
    reputation: {
      composite,
      activityScore,
      reviewScore,
      consistencyScore,
      activeDays7: activeDays,
      actions30d: posts + messages + voiceJoins,
    },
    reviewsSummary: {
      avgRating,
      totalReviews: reviewCount,
      positive: recentReviewsRows.filter((r) => Number(r.rating || 0) >= 4).length,
      neutral: recentReviewsRows.filter((r) => Number(r.rating || 0) === 3).length,
      negative: recentReviewsRows.filter((r) => Number(r.rating || 0) <= 2).length,
    },
    aiSuggestions,
    recentReviews: recentReviewsRows.map((r) => ({
      id: String(r.id),
      reviewerUserId: String(r.reviewer_user_id),
      reviewerDisplayName: String(r.display_name || 'Circle user'),
      rating: Number(r.rating || 0),
      body: String(r.body || ''),
      createdAt: Number(r.created_at || 0),
      updatedAt: Number(r.updated_at || r.created_at || 0),
    })),
    lastActiveAt: Number(activity?.lastActiveAt || 0),
  };
}

/**
 * Public profile card for another member (or self). Respects profile_visibility; never returns email.
 */
async function getUserPublicProfile(viewerUserId, targetUserId) {
  const tid = String(targetUserId || '').trim();
  if (!tid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const row = await one(
    `SELECT
        id,
        display_name,
        avatar_url,
        circle_id,
        gender,
        bio,
        created_at,
        account_status,
        COALESCE(profile_visibility, 'everyone') AS profile_visibility,
        profile_banner_url,
        profile_accent,
        profile_location,
        profile_languages,
        profile_interests,
        profile_purpose,
        profile_occupation,
        profile_relationship,
        profile_website,
        COALESCE(profile_privacy_json, '{}') AS profile_privacy_json,
        last_profile_active_at,
        translation_lang
       FROM users
      WHERE id = ?`,
    [tid]
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const status = String(row.account_status || 'active').toLowerCase();
  if (status === 'suspended' && tid !== viewerUserId) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const isSelf = tid === viewerUserId;
  if (!isSelf && (await blockedEitherWay(viewerUserId, tid))) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!isSelf) {
    const vis = String(row.profile_visibility || 'everyone').toLowerCase();
    if (vis === 'nobody') {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (vis === 'followers') {
      const ok = await one(
        `SELECT 1 AS ok
           FROM follows
          WHERE follower_user_id = ?
            AND target_user_id = ?
          LIMIT 1`,
        [viewerUserId, tid]
      );
      if (!ok) {
        const err = new Error('NOT_FOUND');
        err.code = 'NOT_FOUND';
        throw err;
      }
    }
  }
  const displayName =
    typeof row.display_name === 'string' && row.display_name.trim()
      ? row.display_name.trim().slice(0, 64)
      : 'Circle user';
  let bio = typeof row.bio === 'string' ? row.bio.trim() : '';
  if (bio.length > 480) bio = `${bio.slice(0, 479)}…`;

  const privObj = parseProfilePrivacyJson(row.profile_privacy_json);
  const sharedCircle = isSelf ? true : await sharesAnyCircleWith(viewerUserId, tid);
  const mutual = isSelf ? true : await isMutualFollowers(viewerUserId, tid);
  const ctx = { isSelf, sharedCircle, mutual };

  const pickAbout = (col, key, defPriv) => {
    const raw = typeof row[col] === 'string' ? row[col].trim() : '';
    if (!raw) return null;
    if (!canShowFieldLevel(fieldPriv(privObj, key, defPriv), ctx)) return null;
    return raw;
  };

  const followersRow = await one(
    `SELECT COUNT(*)::bigint AS c
       FROM follows f
       JOIN users u ON u.id = f.follower_user_id
      WHERE f.target_user_id = ?
        AND COALESCE(u.account_status, 'active') <> 'suspended'`,
    [tid]
  );
  const followersCount = Number(followersRow?.c || 0);
  const followingRow = await one(
    `SELECT COUNT(*)::bigint AS c
       FROM follows f
       JOIN users u ON u.id = f.target_user_id
      WHERE f.follower_user_id = ?
        AND COALESCE(u.account_status, 'active') <> 'suspended'`,
    [tid]
  );
  const followingCount = Number(followingRow?.c || 0);
  const followingMe = await one(
    `SELECT 1 FROM follows WHERE follower_user_id = ? AND target_user_id = ? LIMIT 1`,
    [viewerUserId, tid]
  );
  const isFollowing = Boolean(followingMe);

  const statsAllowed = canShowFieldLevel(fieldPriv(privObj, 'stats', 'public'), ctx);
  let stats = null;
  if (statsAllowed) {
    const cj = await one(
      `SELECT COUNT(DISTINCT c.id)::bigint AS c
         FROM chat_members cm
         JOIN circles c ON c.chat_id = cm.chat_id
        WHERE cm.user_id = ?`,
      [tid]
    );
    const dj = await one(
      `SELECT COUNT(*)::bigint AS c FROM posts WHERE author_user_id = ? AND moderation_state <> 'blocked'`,
      [tid]
    );
    const rh = await one(`SELECT COUNT(*)::bigint AS c FROM voice_rooms WHERE host_user_id = ?`, [tid]);
    const rj = await one(
      `SELECT COUNT(DISTINCT room_id)::bigint AS c FROM voice_room_participants WHERE user_id = ?`,
      [tid]
    );
    stats = {
      circlesJoined: Number(cj?.c || 0),
      dropsPosted: Number(dj?.c || 0),
      roomsHosted: Number(rh?.c || 0),
      roomsJoined: Number(rj?.c || 0),
      followersCount,
      followingCount,
    };
  }

  let circlesPreview = [];
  if (canShowFieldLevel(fieldPriv(privObj, 'circles', 'public'), ctx)) {
    circlesPreview = await many(
      `SELECT c.slug, c.title, c.icon_url, cm.joined_at
         FROM chat_members cm
         JOIN circles c ON c.chat_id = cm.chat_id
        WHERE cm.user_id = ?
        ORDER BY cm.joined_at ASC
        LIMIT 16`,
      [tid]
    );
  }

  let voicePresence = null;
  let voiceHostedRecent = [];
  if (canShowFieldLevel(fieldPriv(privObj, 'voice', 'public'), ctx)) {
    voicePresence = await one(
      `SELECT vr.id, vr.title, c.slug AS circle_slug, c.title AS circle_title
         FROM voice_room_participants p
         JOIN voice_rooms vr ON vr.id = p.room_id AND vr.ended_at IS NULL
         JOIN circles c ON c.id = vr.circle_id
        WHERE p.user_id = ? AND p.left_at IS NULL
        LIMIT 1`,
      [tid]
    );
    voiceHostedRecent = await many(
      `SELECT vr.title, c.slug AS circle_slug, vr.started_at
         FROM voice_rooms vr
         JOIN circles c ON c.id = vr.circle_id
        WHERE vr.host_user_id = ?
        ORDER BY vr.started_at DESC
        LIMIT 5`,
      [tid]
    );
  }

  let activity = null;
  if (canShowFieldLevel(fieldPriv(privObj, 'activity', 'public'), ctx)) {
    const la = await one(
      `SELECT MAX(created_at)::bigint AS t FROM posts WHERE author_user_id = ? AND moderation_state <> 'blocked'`,
      [tid]
    );
    const lastPostAt = Number(la?.t || 0);
    const lm = await one(
      `SELECT MAX(created_at)::bigint AS t
         FROM messages
        WHERE sender_id = ?
          AND (deleted_at IS NULL OR deleted_at = 0)`,
      [tid]
    );
    const lastMessageAt = Number(lm?.t || 0);
    const lastActiveAt = Math.max(
      Number(row.last_profile_active_at || 0),
      lastPostAt,
      lastMessageAt
    );
    const dayMs = 86400000;
    const activeToday = lastActiveAt > 0 && Date.now() - lastActiveAt < dayMs;
    activity = {
      lastActiveAt,
      activeToday,
      weeklyBars: [0, 0, 0, 0, 0, 0, 0],
    };
  }
  const statusInsights = await buildStatusInsights(tid, activity);

  const bannerUrl =
    row.profile_banner_url && String(row.profile_banner_url).trim()
      ? String(row.profile_banner_url).trim()
      : null;
  const accent =
    row.profile_accent && /^#[0-9A-Fa-f]{6}$/.test(String(row.profile_accent).trim())
      ? String(row.profile_accent).trim().toLowerCase()
      : null;

  return {
    peerUserId: String(row.id),
    displayName,
    circleId: String(row.circle_id || '').trim(),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    bannerUrl: bannerUrl && canShowFieldLevel(fieldPriv(privObj, 'banner', 'public'), ctx) ? bannerUrl : null,
    accentColor: accent && canShowFieldLevel(fieldPriv(privObj, 'banner', 'public'), ctx) ? accent : null,
    gender: String(row.gender || 'other').trim().toLowerCase(),
    bio: bio || null,
    joinedAt: Number(row.created_at || 0),
    isSelf,
    isFollowing,
    preferredLanguage: String(row.translation_lang || 'en').slice(0, 12),
    about: {
      location: pickAbout('profile_location', 'location', 'public'),
      languages: pickAbout('profile_languages', 'languages', 'public'),
      interests: pickAbout('profile_interests', 'interests', 'public'),
      purpose: pickAbout('profile_purpose', 'purpose', 'public'),
      occupation: pickAbout('profile_occupation', 'occupation', 'public'),
      relationship: pickAbout('profile_relationship', 'relationship', 'connections'),
      website: pickAbout('profile_website', 'website', 'public'),
    },
    stats,
    circles: circlesPreview.map((r) => ({
      slug: String(r.slug || ''),
      title: String(r.title || ''),
      iconUrl: r.icon_url ? String(r.icon_url) : null,
      joinedAt: Number(r.joined_at || 0),
    })),
    voice: {
      inRoom: voicePresence
        ? {
            roomId: String(voicePresence.id),
            title: String(voicePresence.title || 'Voice room'),
            circleSlug: String(voicePresence.circle_slug || ''),
            circleTitle: String(voicePresence.circle_title || ''),
          }
        : null,
      hostedRecent: voiceHostedRecent.map((r) => ({
        title: String(r.title || ''),
        circleSlug: String(r.circle_slug || ''),
        startedAt: Number(r.started_at || 0),
      })),
    },
    activity,
    statusInsights,
  };
}

/**
 * List profile "Circling" (following) or "Circled By" (followers) users.
 * Reuses public-profile visibility checks by resolving the profile first.
 */
async function listUserProfileFollows(viewerUserId, targetUserId, opts = {}) {
  const tid = String(targetUserId || '').trim();
  if (!tid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const mode = String(opts.mode || 'following').toLowerCase() === 'followers' ? 'followers' : 'following';
  const limit = Math.max(1, Math.min(120, Number(opts.limit) || 60));

  // Throws NOT_FOUND / BAD_REQUEST when visibility rules fail.
  await getUserPublicProfile(viewerUserId, tid);

  const rows =
    mode === 'followers'
      ? await many(
          `SELECT
              u.id,
              u.display_name,
              u.circle_id,
              u.avatar_url,
              u.gender,
              f.created_at
             FROM follows f
             JOIN users u ON u.id = f.follower_user_id
            WHERE f.target_user_id = ?
              AND COALESCE(u.account_status, 'active') <> 'suspended'
            ORDER BY f.created_at DESC
            LIMIT ?`,
          [tid, limit]
        )
      : await many(
          `SELECT
              u.id,
              u.display_name,
              u.circle_id,
              u.avatar_url,
              u.gender,
              f.created_at
             FROM follows f
             JOIN users u ON u.id = f.target_user_id
            WHERE f.follower_user_id = ?
              AND COALESCE(u.account_status, 'active') <> 'suspended'
            ORDER BY f.created_at DESC
            LIMIT ?`,
          [tid, limit]
        );

  return rows.map((r) => ({
    peerUserId: String(r.id || ''),
    displayName: String(r.display_name || 'Circle user'),
    circleId: String(r.circle_id || ''),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    gender: String(r.gender || 'other'),
    sinceAt: Number(r.created_at || 0),
  }));
}

/** People you have blocked (viewer-only; no public profile gate). */
async function listMyBlockedUsers(viewerUserId) {
  const vid = String(viewerUserId || '').trim();
  if (!vid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const rows = await many(
    `SELECT
        u.id,
        u.display_name,
        u.circle_id,
        u.avatar_url,
        u.gender,
        b.created_at
       FROM blocked_users b
       JOIN users u ON u.id = b.blocked_user_id
      WHERE b.blocker_user_id = ?
        AND COALESCE(u.account_status, 'active') <> 'suspended'
      ORDER BY b.created_at DESC
      LIMIT 120`,
    [vid]
  );
  return rows.map((r) => ({
    peerUserId: String(r.id || ''),
    displayName: String(r.display_name || 'Circle user'),
    circleId: String(r.circle_id || ''),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    gender: String(r.gender || 'other'),
    sinceAt: Number(r.created_at || 0),
  }));
}

async function blockUser(viewerUserId, targetUserId) {
  const tid = String(targetUserId || '').trim();
  const vid = String(viewerUserId || '').trim();
  if (!tid || tid === vid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const peer = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [tid]);
  if (!peer) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await q(
    `INSERT INTO blocked_users (blocker_user_id, blocked_user_id, created_at) VALUES (?, ?, ?)
     ON CONFLICT (blocker_user_id, blocked_user_id) DO NOTHING`,
    [vid, tid, Date.now()]
  );
  return { ok: true };
}

async function unblockUser(viewerUserId, targetUserId) {
  const tid = String(targetUserId || '').trim();
  const vid = String(viewerUserId || '').trim();
  if (!tid || tid === vid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await q(`DELETE FROM blocked_users WHERE blocker_user_id = ? AND blocked_user_id = ?`, [vid, tid]);
  return { ok: true };
}

/** Persist “remove from list” for a 1:1 DM (per viewer). */
async function hideDmFromList(viewerUserId, peerUserIdRaw) {
  const peer = String(peerUserIdRaw || '').trim();
  const vid = String(viewerUserId || '').trim();
  if (!peer || peer === vid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const [a, b] = vid < peer ? [vid, peer] : [peer, vid];
  const row = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [a, b]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await dmPrefsService.setHiddenFromList(vid, String(row.chat_id), true);
  return { ok: true };
}

async function openPrivateChatByCircleId(currentUserId, circleIdRaw) {
  const peer = await lookupUserByCircleId(circleIdRaw);
  if (!peer) {
    const err = new Error('PEER_NOT_FOUND');
    err.code = 'PEER_NOT_FOUND';
    throw err;
  }
  const peerId = String(peer.id);
  if (peerId === currentUserId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  return openOrCreateDm(currentUserId, peerId);
}

async function listDmChats(userId, { limit = 30, search = '' } = {}) {
  const officialBroadcastService = require('./officialBroadcastService');
  const hiddenDmPeerIds = new Set([
    officialBroadcastService.CIRCLE_OFFICIAL_USER_ID,
    'ai-support-agent',
    'eddie-agent',
    'ghost-agent',
  ]);
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const needle = String(search || '').trim().toLowerCase();
  const rows = await many(
    `SELECT
        d.chat_id,
        CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END AS peer_user_id,
        COALESCE(NULLIF(TRIM(u.display_name), ''), 'Circle user') AS peer_display_name,
        NULLIF(TRIM(u.circle_id), '') AS peer_circle_id,
        u.avatar_url AS peer_avatar_url,
        u.gender AS peer_gender,
        COALESCE(MAX(m.created_at), d.created_at)::bigint AS last_activity_at,
        (
          SELECT COUNT(*)::bigint FROM messages mu
          WHERE mu.chat_id = d.chat_id
            AND mu.deleted_at IS NULL
            AND mu.sender_id <> ?
            AND mu.created_at > COALESCE(
              (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                 FROM chat_members cm
                WHERE cm.chat_id = d.chat_id AND cm.user_id = ?
                LIMIT 1),
              0
            )
        ) AS unread_count,
        COALESCE(
          (
            SELECT COALESCE(m2.text, '')
            FROM messages m2
            WHERE m2.chat_id = d.chat_id
              AND m2.deleted_at IS NULL
            ORDER BY m2.created_at DESC
            LIMIT 1
          ),
          ''
        ) AS last_message_text
      FROM private_chats d
      JOIN users u
        ON u.id = CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END
      LEFT JOIN messages m
        ON m.chat_id = d.chat_id
       AND m.deleted_at IS NULL
      WHERE (d.user1_id = ? OR d.user2_id = ?)
      AND NOT EXISTS (
        SELECT 1 FROM dm_chat_member_prefs hid
        WHERE hid.chat_id = d.chat_id AND hid.user_id = ? AND COALESCE(hid.hidden_from_list, 0) = 1
      )
      AND NOT EXISTS (
        SELECT 1 FROM blocked_users blk
        WHERE (blk.blocker_user_id = ? AND blk.blocked_user_id = (CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END))
           OR (blk.blocked_user_id = ? AND blk.blocker_user_id = (CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END))
      )
      GROUP BY d.chat_id, d.created_at, peer_user_id, peer_display_name, peer_avatar_url, peer_gender, u.circle_id
      ORDER BY COALESCE(MAX(m.created_at), d.created_at) DESC
      LIMIT ?`,
    [userId, userId, userId, userId, userId, userId, userId, userId, userId, userId, userId, lim]
  );
  const supportRows = await many(
    `SELECT
        st.chat_id,
        st.user_id AS support_target_user_id,
        COALESCE(MAX(m.created_at), st.created_at)::bigint AS last_activity_at,
        (
          SELECT COUNT(*)::bigint FROM messages mu
          WHERE mu.chat_id = st.chat_id
            AND mu.deleted_at IS NULL
            AND mu.sender_id <> ?
            AND mu.created_at > COALESCE(
              (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                 FROM chat_members cm
                WHERE cm.chat_id = st.chat_id AND cm.user_id = ?
                LIMIT 1),
              0
            )
        ) AS unread_count,
        COALESCE(
          (
            SELECT COALESCE(m2.text, '')
            FROM messages m2
            WHERE m2.chat_id = st.chat_id
              AND m2.deleted_at IS NULL
            ORDER BY m2.created_at DESC
            LIMIT 1
          ),
          ''
        ) AS last_message_text
      FROM support_threads st
      JOIN chat_members cmv
        ON cmv.chat_id = st.chat_id AND cmv.user_id = ?
      LEFT JOIN messages m
        ON m.chat_id = st.chat_id
       AND m.deleted_at IS NULL
      GROUP BY st.chat_id, st.user_id, st.created_at
      ORDER BY COALESCE(MAX(m.created_at), st.created_at) DESC
      LIMIT ?`,
    [userId, userId, userId, lim]
  );
  const filtered = needle
    ? rows.filter((r) => String(r.peer_display_name || '').toLowerCase().includes(needle))
    : rows;
  const mappedPrivate = filtered
    .map((r) => ({
      chatId: String(r.chat_id),
      peerUserId: String(r.peer_user_id),
      peerDisplayName: String(r.peer_display_name || 'Circle user'),
      peerAvatarUrl: r.peer_avatar_url ? String(r.peer_avatar_url) : null,
      peerGender: String(r.peer_gender || 'other').trim().toLowerCase(),
      peerCircleId: r.peer_circle_id ? String(r.peer_circle_id).trim() : null,
      lastActivityAt: Number(r.last_activity_at || 0),
      lastMessageText: String(r.last_message_text || ''),
      unreadCount: Number(r.unread_count || 0),
    }))
    .filter((r) => !hiddenDmPeerIds.has(r.peerUserId));
  const mappedSupport = [];
  return mappedPrivate
    .sort((a, b) => Number(b.lastActivityAt || 0) - Number(a.lastActivityAt || 0))
    .slice(0, lim);
}

async function listLiveVoiceRooms(userId, { limit = 20, windowMs = 2 * 60 * 60 * 1000 } = {}) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const windowStart = Date.now() - Math.max(60_000, Number(windowMs) || 2 * 60 * 60 * 1000);
  const rows = await many(
    `SELECT
        c.id AS circle_id,
        c.slug,
        c.title,
        c.chat_id,
        c.member_count,
        COUNT(m.id)::bigint AS voice_message_count,
        COUNT(DISTINCT m.sender_id)::bigint AS active_speaker_count,
        MAX(m.created_at)::bigint AS last_voice_at,
        EXISTS (
          SELECT 1
          FROM chat_members cm
          WHERE cm.chat_id = c.chat_id
            AND cm.user_id = ?
        ) AS is_member
      FROM circles c
      JOIN messages m
        ON m.chat_id = c.chat_id
       AND m.type = 'voice'
       AND m.deleted_at IS NULL
       AND m.created_at >= ?
      GROUP BY c.id, c.slug, c.title, c.chat_id, c.member_count
      ORDER BY MAX(m.created_at) DESC
      LIMIT ?`,
    [userId, windowStart, lim]
  );
  return rows.map((r) => ({
    circleId: r.circle_id,
    slug: r.slug,
    title: r.title,
    chatId: r.chat_id,
    memberCount: Number(r.member_count || 0),
    voiceMessageCount: Number(r.voice_message_count || 0),
    activeSpeakerCount: Number(r.active_speaker_count || 0),
    lastVoiceAt: Number(r.last_voice_at || 0),
    isMember: Boolean(r.is_member),
  }));
}

async function participantPreviewsByRoomIds(roomIds, maxPerRoom = 12) {
  const ids = [...new Set(roomIds.map((id) => String(id || '').trim()).filter(Boolean))];
  if (!ids.length) return new Map();
  const ph = ids.map(() => '?').join(',');
  const prow = await many(
    `SELECT p.room_id AS room_id,
            p.user_id AS user_id,
            u.avatar_url AS avatar_url,
            u.display_name AS display_name,
            p.joined_at AS joined_at
       FROM voice_room_participants p
       JOIN users u ON u.id = p.user_id
      WHERE p.room_id IN (${ph})
        AND p.left_at IS NULL
      ORDER BY p.room_id ASC, p.joined_at ASC`,
    ids
  );
  const map = new Map();
  for (const r of prow) {
    const rid = r.room_id;
    let arr = map.get(rid);
    if (!arr) {
      arr = [];
      map.set(rid, arr);
    }
    if (arr.length >= maxPerRoom) continue;
    arr.push({
      userId: r.user_id,
      displayName: (r.display_name && String(r.display_name).trim()) || 'Member',
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    });
  }
  return map;
}

function normalizeRoomKind(kindRaw) {
  const v = String(kindRaw || 'voice').trim().toLowerCase();
  return v === 'video' ? 'video' : 'voice';
}

async function listActiveVoiceRooms(userId, { limit = 20, kind = 'voice' } = {}) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const roomKind = normalizeRoomKind(kind);
  const rows = await many(
    `SELECT
        vr.id AS room_id,
        vr.circle_id,
        c.slug,
        c.title AS circle_title,
        vr.title,
        vr.chat_id,
        vr.host_user_id,
        vr.started_at,
        vr.kind,
        COUNT(vrp.id)::bigint AS participant_count,
        EXISTS (
          SELECT 1 FROM voice_room_participants me
          WHERE me.room_id = vr.id
            AND me.user_id = ?
            AND me.left_at IS NULL
        ) AS joined_by_me
      FROM voice_rooms vr
      JOIN circles c ON c.id = vr.circle_id
      LEFT JOIN voice_room_participants vrp
        ON vrp.room_id = vr.id
       AND vrp.left_at IS NULL
      WHERE vr.ended_at IS NULL
        AND COALESCE(vr.kind, 'voice') = ?
      GROUP BY vr.id, vr.circle_id, c.slug, c.title, vr.title, vr.chat_id, vr.host_user_id, vr.started_at, vr.kind
      ORDER BY vr.started_at DESC
      LIMIT ?`,
    [userId, roomKind, lim]
  );
  const previewMap = await participantPreviewsByRoomIds(
    rows.map((r) => r.room_id),
    12
  );
  return rows.map((r) => ({
    roomId: r.room_id,
    circleId: r.circle_id,
    slug: r.slug,
    circleTitle: r.circle_title,
    title: r.title,
    chatId: r.chat_id,
    hostUserId: r.host_user_id,
    startedAt: Number(r.started_at || 0),
    kind: String(r.kind || 'voice'),
    participantCount: Number(r.participant_count || 0),
    joinedByMe: Boolean(r.joined_by_me),
    participantPreviews: previewMap.get(r.room_id) || [],
  }));
}

async function voiceRoomActiveParticipantCount(roomId) {
  const row = await one(
    `SELECT COUNT(*)::bigint AS c
       FROM voice_room_participants
      WHERE room_id = ?
        AND left_at IS NULL`,
    [roomId]
  );
  return Number(row?.c || 0);
}

async function startVoiceRoom(userId, circleIdRaw, kindRaw = 'voice') {
  const roomKind = normalizeRoomKind(kindRaw);
  let circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    /** Cold DB / migrations: ensure default circles exist, then retry once (common for `main`). */
    await seedCircles();
    circle = await getCircleRow(circleIdRaw);
  }
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(userId, circle.chat_id))) {
    // `main` is the global public circle — anyone authenticated can host a voice room there,
    // so auto-join instead of 403ing. For topic circles, still require membership.
    if (circle.id === 'main') {
      await messageService.addMember(circle.chat_id, userId);
    } else {
      const err = new Error('NOT_MEMBER');
      err.code = 'NOT_MEMBER';
      throw err;
    }
  }

  const existing = await one(
    `SELECT id, circle_id, chat_id, host_user_id, title, started_at, kind
       FROM voice_rooms
      WHERE circle_id = ?
        AND COALESCE(kind, 'voice') = ?
        AND ended_at IS NULL
      LIMIT 1`,
    [circle.id, roomKind]
  );
  if (existing) {
    await joinVoiceRoom(userId, existing.id);
    const participantCount = await voiceRoomActiveParticipantCount(existing.id);
    return {
      roomId: existing.id,
      circleId: existing.circle_id,
      slug: circle.slug,
      circleTitle: circle.title,
      title: existing.title,
      chatId: existing.chat_id,
      hostUserId: existing.host_user_id,
      startedAt: Number(existing.started_at || 0),
      kind: String(existing.kind || 'voice'),
      joinedByMe: true,
      participantCount,
    };
  }

  const roomId = `vr-${crypto.randomUUID()}`;
  const participantId = `vrp-${crypto.randomUUID()}`;
  const now = Date.now();
  const title = roomKind === 'video' ? `${circle.title} Video Room` : `${circle.title} Voice Room`;
  await q(
    `INSERT INTO voice_rooms (id, circle_id, chat_id, host_user_id, title, started_at, ended_at, kind)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
    [roomId, circle.id, circle.chat_id, userId, title, now, roomKind]
  );
  await q(
    `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
     VALUES (?, ?, ?, ?, NULL)`,
    [participantId, roomId, userId, now]
  );
  const participantCount = await voiceRoomActiveParticipantCount(roomId);
  return {
    roomId,
    circleId: circle.id,
    slug: circle.slug,
    circleTitle: circle.title,
    title,
    chatId: circle.chat_id,
    hostUserId: userId,
    startedAt: now,
    kind: roomKind,
    joinedByMe: true,
    participantCount,
  };
}

/**
 * Create a voice/video room with wizard metadata (title, caps, visibility, etc.).
 * Ends any stale active room for the same circle+kind so a fresh session can start.
 */
async function createVoiceRoomDetailed(userId, payload = {}) {
  const circleIdRaw = typeof payload.circleId === 'string' ? payload.circleId : 'main';
  const roomKind = normalizeRoomKind(payload.kind);
  const maxParticipants = Math.min(
    roomKind === 'video' ? 12 : 50,
    Math.max(2, Number(payload.maxParticipants) || (roomKind === 'video' ? 12 : 50))
  );
  const visibility = ['public', 'private', 'circle', 'event'].includes(String(payload.visibility))
    ? String(payload.visibility)
    : 'public';
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim().slice(0, 120)
      : roomKind === 'video'
        ? 'Video room'
        : 'Voice room';
  const description =
    typeof payload.description === 'string' ? payload.description.trim().slice(0, 500) : '';
  const language = typeof payload.language === 'string' ? payload.language.trim().slice(0, 16) : null;
  const lowDataMode = payload.lowDataMode ? 1 : 0;
  const waitingRoom = payload.waitingRoom ? 1 : 0;
  const scheduledAt =
    payload.scheduledAt != null && Number.isFinite(Number(payload.scheduledAt))
      ? Number(payload.scheduledAt)
      : null;

  let circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    await seedCircles();
    circle = await getCircleRow(circleIdRaw);
  }
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(userId, circle.chat_id))) {
    if (circle.id === 'main') {
      await messageService.addMember(circle.chat_id, userId);
    } else {
      const err = new Error('NOT_MEMBER');
      err.code = 'NOT_MEMBER';
      throw err;
    }
  }

  await q(
    `UPDATE voice_rooms SET ended_at = ?
      WHERE circle_id = ? AND COALESCE(kind, 'voice') = ? AND ended_at IS NULL`,
    [Date.now(), circle.id, roomKind]
  );

  const roomId = `vr-${crypto.randomUUID()}`;
  const participantId = `vrp-${crypto.randomUUID()}`;
  const inviteToken = `r-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = Date.now();
  await q(
    `INSERT INTO voice_rooms (
      id, circle_id, chat_id, host_user_id, title, started_at, ended_at, kind,
      description, visibility, language, low_data_mode, waiting_room, scheduled_at,
      max_participants, invite_token
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      roomId,
      circle.id,
      circle.chat_id,
      userId,
      title,
      now,
      roomKind,
      description || null,
      visibility,
      language,
      lowDataMode,
      waitingRoom,
      scheduledAt,
      maxParticipants,
      inviteToken,
    ]
  );
  await q(
    `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
     VALUES (?, ?, ?, ?, NULL)`,
    [participantId, roomId, userId, now]
  );
  const participantCount = await voiceRoomActiveParticipantCount(roomId);
  return {
    roomId,
    circleId: circle.id,
    slug: circle.slug,
    circleTitle: circle.title,
    title,
    chatId: circle.chat_id,
    hostUserId: userId,
    startedAt: now,
    kind: roomKind,
    joinedByMe: true,
    participantCount,
    maxParticipants,
    visibility,
    inviteToken,
    description: description || null,
    language,
    lowDataMode: Boolean(lowDataMode),
    waitingRoom: Boolean(waitingRoom),
    scheduledAt,
  };
}

async function discoverVoiceRooms(userId, { limit = 30, language, kind } = {}) {
  const cap = Math.min(50, Math.max(1, Number(limit) || 30));
  const lang = typeof language === 'string' && language.trim() ? language.trim() : null;
  const roomKind = kind ? normalizeRoomKind(kind) : null;
  const params = [];
  let where = `vr.ended_at IS NULL AND COALESCE(vr.visibility, 'public') IN ('public', 'circle')`;
  if (lang) {
    where += ` AND (vr.language IS NULL OR vr.language = ?)`;
    params.push(lang);
  }
  if (roomKind) {
    where += ` AND COALESCE(vr.kind, 'voice') = ?`;
    params.push(roomKind);
  }
  params.push(cap);
  const rows = await many(
    `SELECT vr.id AS room_id, vr.circle_id, vr.title, vr.host_user_id, vr.started_at,
            COALESCE(vr.kind, 'voice') AS kind, vr.max_participants, vr.visibility, vr.language,
            c.title AS circle_title, c.slug
       FROM voice_rooms vr
       JOIN circles c ON c.id = vr.circle_id
      WHERE ${where}
      ORDER BY vr.started_at DESC
      LIMIT ?`,
    params
  );
  const out = [];
  for (const r of rows) {
    const participantCount = await voiceRoomActiveParticipantCount(r.room_id);
    out.push({
      roomId: String(r.room_id),
      circleId: String(r.circle_id),
      circleTitle: String(r.circle_title || 'Circle'),
      slug: String(r.slug || ''),
      title: String(r.title || 'Room'),
      hostUserId: String(r.host_user_id || ''),
      startedAt: Number(r.started_at || 0),
      kind: String(r.kind || 'voice'),
      participantCount,
      maxParticipants: Number(r.max_participants || 50),
      visibility: String(r.visibility || 'public'),
      language: r.language ? String(r.language) : null,
    });
  }
  return out;
}

async function getVoiceRoomByInviteToken(inviteToken) {
  const tok = String(inviteToken || '').trim();
  if (!tok) return null;
  const row = await one(
    `SELECT id, circle_id, chat_id, host_user_id, title, started_at, ended_at, kind, invite_token
       FROM voice_rooms
      WHERE invite_token = ?
      LIMIT 1`,
    [tok]
  );
  if (!row || row.ended_at != null) return null;
  return row;
}

async function ensureAiCircleTestRoom(hostUserId) {
  const circle = await getCircleRow('hatchcore');
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(hostUserId, circle.chat_id))) {
    await messageService.addMember(circle.chat_id, hostUserId);
    await syncCircleMemberCount(circle.chat_id, circle.id);
  }
  const existing = await one(
    `SELECT id, circle_id, chat_id, host_user_id, title, started_at
       FROM voice_rooms
      WHERE circle_id = ?
        AND title = 'Hatchcore Circle Test Room'
        AND ended_at IS NULL
      LIMIT 1`,
    [circle.id]
  );
  if (existing) {
    await joinVoiceRoom(hostUserId, existing.id);
    return {
      roomId: existing.id,
      circleId: existing.circle_id,
      slug: circle.slug,
      circleTitle: circle.title,
      title: existing.title,
      chatId: existing.chat_id,
      hostUserId: existing.host_user_id,
      startedAt: Number(existing.started_at || 0),
      joinedByMe: true,
    };
  }
  const roomId = `vr-${crypto.randomUUID()}`;
  const now = Date.now();
  await q(
    `INSERT INTO voice_rooms (id, circle_id, chat_id, host_user_id, title, started_at, ended_at)
     VALUES (?, ?, ?, ?, 'Hatchcore Circle Test Room', ?, NULL)`,
    [roomId, circle.id, circle.chat_id, hostUserId, now]
  );
  await q(
    `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
     VALUES (?, ?, ?, ?, NULL)`,
    [`vrp-${crypto.randomUUID()}`, roomId, hostUserId, now]
  );
  return {
    roomId,
    circleId: circle.id,
    slug: circle.slug,
    circleTitle: circle.title,
    title: 'Hatchcore Circle Test Room',
    chatId: circle.chat_id,
    hostUserId,
    startedAt: now,
    joinedByMe: true,
  };
}

async function joinVoiceRoom(userId, roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  if (!roomId) {
    const err = new Error('BAD_ROOM');
    err.code = 'BAD_ROOM';
    throw err;
  }
  const room = await one(
    `SELECT vr.id, vr.circle_id, vr.chat_id, c.slug
       FROM voice_rooms vr
       JOIN circles c ON c.id = vr.circle_id
      WHERE vr.id = ?
        AND vr.ended_at IS NULL
      LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(userId, room.chat_id))) {
    const err = new Error('NOT_MEMBER');
    err.code = 'NOT_MEMBER';
    throw err;
  }
  const already = await one(
    `SELECT id
       FROM voice_room_participants
      WHERE room_id = ?
        AND user_id = ?
        AND left_at IS NULL
      LIMIT 1`,
    [roomId, userId]
  );
  if (!already) {
    await q(
      `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
       VALUES (?, ?, ?, ?, NULL)`,
      [`vrp-${crypto.randomUUID()}`, roomId, userId, Date.now()]
    );
  }
  return { ok: true, roomId };
}

async function leaveVoiceRoom(userId, roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  if (!roomId) return { ok: true };
  await q(
    `UPDATE voice_room_participants
        SET left_at = ?
      WHERE room_id = ?
        AND user_id = ?
        AND left_at IS NULL`,
    [Date.now(), roomId, userId]
  );
  const activeCount = await one(
    `SELECT COUNT(*)::bigint AS c
       FROM voice_room_participants
      WHERE room_id = ?
        AND left_at IS NULL`,
    [roomId]
  );
  if (Number(activeCount?.c || 0) <= 0) {
    await q(
      `UPDATE voice_rooms
          SET ended_at = ?
        WHERE id = ?
          AND ended_at IS NULL`,
      [Date.now(), roomId]
    );
  }
  return { ok: true };
}

async function listVoiceRoomParticipants(roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  const room = await one(
    `SELECT id, title, circle_id, chat_id, host_user_id, started_at, kind
       FROM voice_rooms
      WHERE id = ?
        AND ended_at IS NULL
      LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const rows = await many(
    `SELECT p.user_id, p.joined_at, u.display_name, u.avatar_url
       FROM voice_room_participants p
       JOIN users u ON u.id = p.user_id
      WHERE p.room_id = ?
        AND p.left_at IS NULL
      ORDER BY p.joined_at ASC`,
    [roomId]
  );
  return {
    roomId: room.id,
    title: room.title,
    kind: String(room.kind || 'voice'),
    participants: rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name || 'Circle user',
      avatarUrl: r.avatar_url || null,
      isHost: String(r.user_id || '') === String(room.host_user_id || ''),
      joinedAt: Number(r.joined_at || 0),
    })),
  };
}

function normalizeRoomModerationAction(actionRaw) {
  const action = String(actionRaw || '').trim().toLowerCase();
  if (action === 'mute') return 'mute';
  if (action === 'remove') return 'remove';
  if (action === 'end') return 'end';
  return '';
}

async function moderateVoiceRoom(hostUserId, roomIdRaw, actionRaw, targetUserIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  if (!roomId) {
    const err = new Error('BAD_ROOM');
    err.code = 'BAD_ROOM';
    throw err;
  }
  const action = normalizeRoomModerationAction(actionRaw);
  if (!action) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const room = await one(
    `SELECT id, host_user_id
       FROM voice_rooms
      WHERE id = ?
        AND ended_at IS NULL
      LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(room.host_user_id || '') !== String(hostUserId || '')) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (action === 'end') {
    const now = Date.now();
    await q(
      `UPDATE voice_rooms
          SET ended_at = ?
        WHERE id = ?
          AND ended_at IS NULL`,
      [now, roomId]
    );
    await q(
      `UPDATE voice_room_participants
          SET left_at = ?
        WHERE room_id = ?
          AND left_at IS NULL`,
      [now, roomId]
    );
    return { ok: true, action: 'end', roomId };
  }
  const targetUserId = String(targetUserIdRaw || '').trim();
  if (!targetUserId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (targetUserId === String(hostUserId || '')) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const targetActive = await one(
    `SELECT id
       FROM voice_room_participants
      WHERE room_id = ?
        AND user_id = ?
        AND left_at IS NULL
      LIMIT 1`,
    [roomId, targetUserId]
  );
  if (!targetActive) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (action === 'remove') {
    const now = Date.now();
    await q(
      `UPDATE voice_room_participants
          SET left_at = ?
        WHERE room_id = ?
          AND user_id = ?
          AND left_at IS NULL`,
      [now, roomId, targetUserId]
    );
    const activeCount = await one(
      `SELECT COUNT(*)::bigint AS c
         FROM voice_room_participants
        WHERE room_id = ?
          AND left_at IS NULL`,
      [roomId]
    );
    if (Number(activeCount?.c || 0) <= 0) {
      await q(
        `UPDATE voice_rooms
            SET ended_at = ?
          WHERE id = ?
            AND ended_at IS NULL`,
        [now, roomId]
      );
    }
  }
  return { ok: true, action, roomId, targetUserId };
}

const CIRCLE_MOD_CMD = /^#(ban|mute|warn)@([a-zA-Z0-9_.-]+)\s*$/i;

async function resolveCircleChatMember(chatId, handleRaw) {
  const needle = String(handleRaw || '').trim().toLowerCase();
  if (!needle) return null;
  const rows = await many(
    `SELECT u.id AS user_id, u.display_name, u.circle_id
       FROM chat_members cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.chat_id = ?
      LIMIT 500`,
    [chatId]
  );
  for (const r of rows) {
    const dn = String(r.display_name || '').trim().toLowerCase();
    const cid = String(r.circle_id || '').trim().toLowerCase();
    const uid = String(r.user_id || '').trim().toLowerCase();
    if (dn === needle || cid === needle || uid === needle || dn.replace(/\s+/g, '') === needle) {
      return String(r.user_id);
    }
  }
  return null;
}

async function getCircleAdminBindingForChat(userId, chatId) {
  const circleRow = await one(`SELECT c.id FROM circles c WHERE c.chat_id = ? LIMIT 1`, [chatId]);
  if (!circleRow) return null;
  const binding = await one(
    `SELECT badge_label FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ? LIMIT 1`,
    [String(circleRow.id), userId]
  );
  if (!binding) return null;
  return {
    circleId: String(circleRow.id),
    badgeLabel: String(binding.badge_label || 'Circle Admin'),
  };
}

/** Intercepts #ban@user / #mute@user / #warn@user in public circle chats. */
async function tryCircleAdminModerationCommand({ chatId, senderId, text }) {
  const match = String(text || '').trim().match(CIRCLE_MOD_CMD);
  if (!match) return null;
  const admin = await getCircleAdminBindingForChat(senderId, chatId);
  if (!admin) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const action = match[1].toLowerCase();
  const targetHandle = match[2];
  const targetUserId = await resolveCircleChatMember(chatId, targetHandle);
  if (!targetUserId) {
    return { notice: `Could not find @${targetHandle} in this Circle.` };
  }
  if (targetUserId === senderId) {
    return { notice: 'You cannot moderate yourself with this command.' };
  }
  const t = Date.now();
  if (action === 'ban') {
    await q('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?', [chatId, targetUserId]);
    const circleRow = await one(`SELECT id FROM circles WHERE chat_id = ? LIMIT 1`, [chatId]);
    if (circleRow) {
      await syncCircleMemberCount(chatId, circleRow.id);
    }
    return { notice: `${admin.badgeLabel} banned @${targetHandle} from this Circle.` };
  }
  if (action === 'mute') {
    const until = t + 60 * 60 * 1000;
    await q(`UPDATE users SET posting_muted_until = ? WHERE id = ?`, [until, targetUserId]);
    return { notice: `${admin.badgeLabel} muted @${targetHandle} for 60 minutes.` };
  }
  if (action === 'warn') {
    return { notice: `${admin.badgeLabel} warned @${targetHandle}. Further violations may lead to mute or removal.` };
  }
  return null;
}

module.exports = {
  seedCircles,
  syncAllCircleMemberCounts,
  listDiscoverCircles,
  listLiveVoiceRooms,
  listActiveVoiceRooms,
  startVoiceRoom,
  createVoiceRoomDetailed,
  discoverVoiceRooms,
  getVoiceRoomByInviteToken,
  ensureAiCircleTestRoom,
  joinVoiceRoom,
  leaveVoiceRoom,
  listVoiceRoomParticipants,
  moderateVoiceRoom,
  tryCircleAdminModerationCommand,
  getCircleAdminBindingForChat,
  getCircleContext,
  joinCircle,
  getCircleMemberCount,
  getCircleCanonicalId,
  leaveCircle,
  openOrCreateDm,
  openOrCreateSupportThread,
  listDmChats,
  hideDmFromList,
  listDiscoverableUsersForDm,
  waveDiscoverUserDm,
  lookupUserByCircleId,
  getUserPublicProfile,
  listUserProfileFollows,
  listMyBlockedUsers,
  blockUser,
  unblockUser,
  openPrivateChatByCircleId,
  listCircleReviews,
  createCircleReview,
  updateCircleReviewByAuthor,
  deleteCircleReview,
  listCircleComments,
  createCircleComment,
  listUserProfileReviews,
  createOrUpdateUserProfileReview,
  updateUserProfileReviewByAuthor,
  deleteUserProfileReview,
};
