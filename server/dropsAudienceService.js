const { many, one, q } = require('./db');
const dropsRecommendation = require('./dropsRecommendation');
const aiRouter = require('./aiRouter');

const ACTIVE_NOW_MS = 15 * 60 * 1000;
const ACTIVE_TODAY_MS = 24 * 3_600_000;

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(String(raw));
  } catch {
    return fallback;
  }
}

function normalizeAudienceMode(mode) {
  const m = String(mode || 'everyone').trim().toLowerCase();
  if (m === 'restrict' || m === 'promote') return m;
  return 'everyone';
}

function normalizeAudiencePool(pool) {
  const p = String(pool || 'circle_members').trim().toLowerCase();
  if (p === 'followers' || p === 'platform') return p;
  return 'circle_members';
}

function profileTokens(raw) {
  const parts = String(raw || '')
    .split(/[,;\n|/#]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2 && s.length <= 72);
  return [...new Set(parts)];
}

function extractHashtagsFromText(text) {
  const tags = [];
  const re = /#([\p{L}\p{N}_]{2,40})/gu;
  let m;
  const hay = String(text || '');
  while ((m = re.exec(hay)) !== null) {
    tags.push(String(m[1]).toLowerCase());
  }
  return [...new Set(tags)];
}

function normalizeAudienceFilters(raw) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const countries = Array.isArray(f.countries)
    ? f.countries.map((c) => String(c).trim().toLowerCase()).filter(Boolean).slice(0, 12)
    : [];
  const genders = Array.isArray(f.genders)
    ? f.genders.map((g) => String(g).trim().toLowerCase()).filter((g) => ['male', 'female', 'other'].includes(g)).slice(0, 3)
    : [];
  const languages = Array.isArray(f.languages)
    ? f.languages.map((l) => String(l).trim().toLowerCase()).filter(Boolean).slice(0, 8)
    : [];
  const interestTags = Array.isArray(f.interestTags)
    ? f.interestTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 16)
    : [];
  const ageMinRaw = Number(f.ageMin);
  const ageMaxRaw = Number(f.ageMax);
  const ageMin = Number.isFinite(ageMinRaw) ? Math.max(13, Math.min(120, Math.round(ageMinRaw))) : null;
  const ageMax = Number.isFinite(ageMaxRaw) ? Math.max(13, Math.min(120, Math.round(ageMaxRaw))) : null;
  const activity = f.activity === 'active_today' || f.activity === 'active_now' ? f.activity : null;
  return {
    countries,
    genders,
    languages,
    interestTags,
    ageMin: ageMin != null && ageMax != null && ageMin > ageMax ? ageMax : ageMin,
    ageMax: ageMin != null && ageMax != null && ageMin > ageMax ? ageMin : ageMax,
    activity,
  };
}

function hasActiveFilters(filters) {
  const f = normalizeAudienceFilters(filters);
  return Boolean(
    f.countries.length ||
      f.genders.length ||
      f.languages.length ||
      f.interestTags.length ||
      (f.ageMin != null && f.ageMax != null) ||
      f.activity
  );
}

function userMatchesFilters(row, filters) {
  const f = normalizeAudienceFilters(filters);
  if (!hasActiveFilters(f)) return true;

  if (f.countries.length) {
    const c = String(row.country || '').trim().toLowerCase();
    if (!c || !f.countries.includes(c)) return false;
  }
  if (f.genders.length) {
    const g = String(row.gender || '').trim().toLowerCase();
    if (!g || !f.genders.includes(g)) return false;
  }
  if (f.ageMin != null && f.ageMax != null) {
    const age = Number(row.age);
    if (!Number.isFinite(age) || age < f.ageMin || age > f.ageMax) return false;
  }
  if (f.languages.length) {
    const tl = String(row.translation_lang || '').trim().toLowerCase();
    const langs = String(row.profile_languages || '').toLowerCase();
    const hit = f.languages.some((lang) => tl === lang || langs.includes(lang));
    if (!hit) return false;
  }
  if (f.interestTags.length) {
    const interests = String(row.profile_interests || '').toLowerCase();
    const hit = f.interestTags.some((tag) => interests.includes(tag));
    if (!hit) return false;
  }
  if (f.activity === 'active_now') {
    const last = Number(row.last_profile_active_at || 0);
    if (!last || Date.now() - last > ACTIVE_NOW_MS) return false;
  } else if (f.activity === 'active_today') {
    const last = Number(row.last_profile_active_at || 0);
    if (!last || Date.now() - last > ACTIVE_TODAY_MS) return false;
  }
  return true;
}

function scoreUserForPost(row, filters, captionTags) {
  const f = normalizeAudienceFilters(filters);
  let score = 0;
  const reasons = [];

  if (f.interestTags.length) {
    const interests = String(row.profile_interests || '').toLowerCase();
    let hits = 0;
    for (const tag of f.interestTags) {
      if (interests.includes(tag)) hits += 1;
    }
    for (const tag of captionTags) {
      if (interests.includes(tag)) hits += 1;
    }
    if (hits) {
      score += Math.min(110, hits * 22);
      reasons.push('interests');
    }
  }
  if (f.languages.length) {
    const tl = String(row.translation_lang || '').trim().toLowerCase();
    const langs = String(row.profile_languages || '').toLowerCase();
    if (f.languages.some((lang) => tl === lang || langs.includes(lang))) {
      score += 48;
      reasons.push('language');
    }
  }
  if (f.countries.length) {
    const c = String(row.country || '').trim().toLowerCase();
    if (f.countries.includes(c)) {
      score += 40;
      reasons.push('country');
    }
  }
  if (f.genders.length) {
    const g = String(row.gender || '').trim().toLowerCase();
    if (f.genders.includes(g)) {
      score += 12;
      reasons.push('gender');
    }
  }
  if (f.ageMin != null && f.ageMax != null) {
    const age = Number(row.age);
    if (Number.isFinite(age) && age >= f.ageMin && age <= f.ageMax) {
      score += 18;
      reasons.push('age');
    }
  }
  if (f.activity) {
    const last = Number(row.last_profile_active_at || 0);
    if (last && Date.now() - last <= (f.activity === 'active_now' ? ACTIVE_NOW_MS : ACTIVE_TODAY_MS)) {
      score += 14;
      reasons.push('activity');
    }
  }
  return { score, reasons: [...new Set(reasons)] };
}

async function assertIsCircleMember(userId, circleId) {
  const member = await one(
    `SELECT 1 AS ok FROM chat_members cm
     INNER JOIN circles c ON c.chat_id = cm.chat_id AND c.id = ?
     WHERE cm.user_id = ? LIMIT 1`,
    [circleId, userId]
  );
  if (!member?.ok) {
    const err = new Error('NOT_MEMBER');
    err.code = 'NOT_MEMBER';
    throw err;
  }
}

const USER_AUDIENCE_COLS = `u.id, u.display_name, u.avatar_url, u.country, u.gender, u.age,
            u.profile_interests, u.profile_languages, u.translation_lang, u.last_profile_active_at`;

async function listCircleMemberRows(circleId, excludeUserId = null) {
  const params = [circleId];
  let excludeSql = '';
  if (excludeUserId) {
    excludeSql = ' AND u.id <> ?';
    params.push(excludeUserId);
  }
  return many(
    `SELECT ${USER_AUDIENCE_COLS}
     FROM chat_members cm
     INNER JOIN circles c ON c.chat_id = cm.chat_id AND c.id = ?
     INNER JOIN users u ON u.id = cm.user_id
     WHERE 1=1 ${excludeSql}`,
    params
  );
}

async function listFollowerRows(authorUserId, excludeUserId = null) {
  const params = [authorUserId];
  let excludeSql = '';
  if (excludeUserId) {
    excludeSql = ' AND u.id <> ?';
    params.push(excludeUserId);
  }
  return many(
    `SELECT ${USER_AUDIENCE_COLS}
     FROM follows f
     INNER JOIN users u ON u.id = f.follower_user_id
     WHERE f.target_user_id = ? ${excludeSql}
     LIMIT 800`,
    params
  );
}

async function listPlatformRows(excludeUserId = null) {
  const params = [];
  let excludeSql = '';
  if (excludeUserId) {
    excludeSql = ' AND u.id <> ?';
    params.push(excludeUserId);
  }
  return many(
    `SELECT ${USER_AUDIENCE_COLS}
     FROM users u
     WHERE u.circle_id IS NOT NULL AND TRIM(u.circle_id) <> ''
       AND COALESCE(u.profile_visibility, 'everyone') <> 'nobody'
       AND NOT EXISTS (
         SELECT 1 FROM user_roles ur WHERE ur.user_id = u.id AND ur.role IN ('admin', 'superadmin')
       )
       ${excludeSql}
     ORDER BY u.last_profile_active_at DESC NULLS LAST
     LIMIT 400`,
    params
  );
}

async function listPoolRows({ authorUserId, circleId, pool }) {
  const p = normalizeAudiencePool(pool);
  if (p === 'followers') return listFollowerRows(authorUserId, authorUserId);
  if (p === 'platform') return listPlatformRows(authorUserId);
  const circleIdTrim = String(circleId || '').trim();
  if (!circleIdTrim) return [];
  return listCircleMemberRows(circleIdTrim, authorUserId);
}

function mapSampleUser(row, score, reasons) {
  return {
    userId: String(row.id),
    displayName: String(row.display_name || 'Circle user'),
    avatarUrl: row.avatar_url || null,
    country: row.country || null,
    gender: row.gender || null,
    age: row.age != null ? Number(row.age) : null,
    score: Number(score || 0),
    matchReasons: Array.isArray(reasons) ? reasons : [],
  };
}

async function previewAudience({
  userId,
  circleId,
  audienceMode = 'everyone',
  audiencePool = 'circle_members',
  audienceFilters = {},
  caption = '',
  composerTags = [],
}) {
  const mode = normalizeAudienceMode(audienceMode);
  const pool = normalizeAudiencePool(audiencePool);
  const circleIdTrim = String(circleId || '').trim();
  if (pool === 'circle_members') {
    if (!circleIdTrim) {
      return { eligibleCount: 0, totalPool: 0, sampleUsers: [], topMatchReason: null, mode, pool };
    }
    await assertIsCircleMember(userId, circleIdTrim);
  }

  const filters = normalizeAudienceFilters(audienceFilters);
  const captionTags = [
    ...new Set([...extractHashtagsFromText(caption), ...composerTags.map((t) => String(t).toLowerCase())]),
  ];
  const members = await listPoolRows({ authorUserId: userId, circleId: circleIdTrim, pool });
  const totalPool = members.length;

  let eligible = members;
  if (mode === 'restrict' && hasActiveFilters(filters)) {
    eligible = members.filter((row) => userMatchesFilters(row, filters));
  }

  const scored = eligible
    .map((row) => {
      const { score, reasons } = scoreUserForPost(row, filters, captionTags);
      return { row, score, reasons };
    })
    .sort((a, b) => b.score - a.score);

  const sampleUsers = scored.slice(0, 8).map(({ row, score, reasons }) => mapSampleUser(row, score, reasons));
  const topMatchReason = sampleUsers[0]?.matchReasons?.[0] || null;

  return {
    eligibleCount: mode === 'everyone' ? totalPool : eligible.length,
    totalPool,
    sampleUsers,
    topMatchReason,
    mode,
    pool,
  };
}

async function persistAudienceCandidates(postId, candidates) {
  const pid = String(postId || '').trim();
  if (!pid || !Array.isArray(candidates) || !candidates.length) return;
  const ts = Date.now();
  for (const c of candidates.slice(0, 500)) {
    const uid = String(c.userId || c.user_id || '').trim();
    if (!uid) continue;
    await q(
      `INSERT INTO post_audience_candidates (post_id, user_id, score, reason_json, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (post_id, user_id) DO UPDATE SET score = EXCLUDED.score, reason_json = EXCLUDED.reason_json`,
      [pid, uid, Number(c.score || 0), JSON.stringify(c.matchReasons || c.reasons || []), ts]
    );
  }
}

async function buildRestrictCandidates({ authorUserId, circleId, pool, filters, captionTags }) {
  const members = await listPoolRows({ authorUserId, circleId, pool });
  const filtersNorm = normalizeAudienceFilters(filters);
  return members
    .filter((row) => userMatchesFilters(row, filtersNorm))
    .map((row) => {
      const { score, reasons } = scoreUserForPost(row, filtersNorm, captionTags);
      return { userId: row.id, score, matchReasons: reasons };
    });
}

function buildFeedAudienceSql() {
  return `
    AND (
      COALESCE(p.audience_mode, 'everyone') IN ('everyone', 'promote')
      OR (
        COALESCE(p.audience_mode, 'everyone') = 'restrict'
        AND EXISTS (
          SELECT 1 FROM post_audience_candidates pac
          WHERE pac.post_id = p.id AND pac.user_id = ?
        )
      )
    )
    AND (
      p.visibility = 'public'
      OR EXISTS (
        SELECT 1 FROM post_audience_candidates pac_pf
        WHERE pac_pf.post_id = p.id AND pac_pf.user_id = ?
          AND COALESCE(p.audience_pool, 'circle_members') IN ('platform', 'followers')
      )
      OR (
        COALESCE(p.visibility, 'circle') = 'circle'
        AND (
          p.circle_id IS NULL
          OR EXISTS (
            SELECT 1 FROM chat_members cm_vis
            INNER JOIN circles c_vis ON c_vis.chat_id = cm_vis.chat_id AND c_vis.id = p.circle_id
            WHERE cm_vis.user_id = ?
          )
        )
      )
    )`;
}

async function recordAudienceView({ postId, viewerId, viewerRow }) {
  const post = await one(
    `SELECT audience_mode, audience_filters_json, composer_tags_json, audience_matched_views, audience_other_views
     FROM posts WHERE id = ? LIMIT 1`,
    [postId]
  );
  if (!post) return;
  const mode = normalizeAudienceMode(post.audience_mode);
  const filters = safeJsonParse(post.audience_filters_json, {});
  const tags = safeJsonParse(post.composer_tags_json, []);
  const matched =
    mode !== 'everyone' && hasActiveFilters(filters) && viewerRow && userMatchesFilters(viewerRow, filters);
  if (matched) {
    await q(`UPDATE posts SET audience_matched_views = audience_matched_views + 1 WHERE id = ?`, [postId]);
  } else if (mode === 'promote' || mode === 'restrict') {
    await q(`UPDATE posts SET audience_other_views = audience_other_views + 1 WHERE id = ?`, [postId]);
  }
}

async function listAudiencePresets(userId) {
  const rows = await many(
    `SELECT id, label, payload_json, created_at, updated_at
     FROM drop_audience_presets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20`,
    [userId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    label: String(r.label || 'Preset'),
    payload: safeJsonParse(r.payload_json, {}),
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
  }));
}

async function saveAudiencePreset(userId, { id, label, payload }) {
  const presetId = id ? String(id).trim() : require('crypto').randomUUID();
  const ts = Date.now();
  const safeLabel = String(label || 'My audience').trim().slice(0, 80) || 'My audience';
  const payloadStr = JSON.stringify(payload && typeof payload === 'object' ? payload : {}).slice(0, 12_000);
  await q(
    `INSERT INTO drop_audience_presets (id, user_id, label, payload_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET label = EXCLUDED.label, payload_json = EXCLUDED.payload_json, updated_at = EXCLUDED.updated_at`,
    [presetId, userId, safeLabel, payloadStr, ts, ts]
  );
  return { id: presetId, label: safeLabel };
}

async function deleteAudiencePreset(userId, presetId) {
  await q(`DELETE FROM drop_audience_presets WHERE user_id = ? AND id = ?`, [userId, String(presetId || '').trim()]);
}

function computePromoteBoost(post, viewerRow, captionTags) {
  if (post.audienceMode !== 'promote') return 0;
  const filters = post.audienceFilters || {};
  if (!hasActiveFilters(filters)) return 0;
  if (!viewerRow || !userMatchesFilters(viewerRow, filters)) return 0;
  const { score } = scoreUserForPost(viewerRow, filters, captionTags);
  return Math.min(0.45, 0.12 + score / 400);
}

async function suggestAudience({ userId, circleId, caption = '', composerTags = [] }) {
  const circleIdTrim = String(circleId || '').trim();
  await assertIsCircleMember(userId, circleIdTrim);
  const captionTrim = String(caption || '').trim().slice(0, 600);
  const tags = [
    ...new Set([...extractHashtagsFromText(captionTrim), ...composerTags.map((t) => String(t).toLowerCase())]),
  ];
  const topics = dropsRecommendation.extractTopicsFromText(captionTrim, null);

  let filters = normalizeAudienceFilters({ interestTags: [...tags, ...topics.slice(0, 4)] });
  let rationale = 'Matched interest tags from your caption.';
  let suggestedMode = 'promote';
  let aiSuggested = false;
  let deepseekAdvice = null;

  try {
    const routed = await aiRouter.suggestAudience({
      caption: captionTrim,
      tags,
      topics,
    });
    if (routed?.parsed) {
      const parsed = routed.parsed;
      filters = normalizeAudienceFilters({
        countries: parsed.countries,
        genders: parsed.genders,
        languages: parsed.languages,
        interestTags: parsed.interestTags?.length ? parsed.interestTags : filters.interestTags,
        ageMin: parsed.ageMin,
        ageMax: parsed.ageMax,
        activity: parsed.activity,
      });
      if (routed.suggestedMode === 'restrict' || routed.suggestedMode === 'promote') {
        suggestedMode = routed.suggestedMode;
      }
      if (typeof routed.rationale === 'string' && routed.rationale.trim()) {
        rationale = routed.rationale.trim().slice(0, 280);
      }
      aiSuggested = routed.provider === 'local_qwen';
      deepseekAdvice = routed.deepseekAdvice || null;
    }
  } catch {
    /* heuristic fallback */
  }

  const preview = await previewAudience({
    userId,
    circleId: circleIdTrim,
    audienceMode: suggestedMode,
    audiencePool: 'circle_members',
    audienceFilters: filters,
    caption: captionTrim,
    composerTags: tags,
  });

  return {
    suggestedMode,
    audienceFilters: filters,
    rationale,
    aiSuggested,
    deepseekAdvice,
    preview,
  };
}

module.exports = {
  normalizeAudienceMode,
  normalizeAudiencePool,
  normalizeAudienceFilters,
  extractHashtagsFromText,
  hasActiveFilters,
  userMatchesFilters,
  scoreUserForPost,
  assertIsCircleMember,
  listCircleMemberRows,
  listPoolRows,
  previewAudience,
  persistAudienceCandidates,
  buildRestrictCandidates,
  buildFeedAudienceSql,
  computePromoteBoost,
  suggestAudience,
  recordAudienceView,
  listAudiencePresets,
  saveAudiencePreset,
  deleteAudiencePreset,
};
