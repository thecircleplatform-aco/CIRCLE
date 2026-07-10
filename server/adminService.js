const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { one, many, q } = require('./db');
const { getServerEnv } = require('./envConfig');
const r2Presign = require('./r2Presign');
const { allocateCircleId } = require('./circleId');
const circleRegistryService = require('./circleRegistryService');
const circleSpaceService = require('./circleSpaceService');

function now() {
  return Date.now();
}

function parseJson(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function sanitizeBlogHtml(raw) {
  const input = String(raw || '');
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\s(href|src)\s*=\s*(['"])\s*javascript:[\s\S]*?\2/gi, ' $1="#"');
}

function htmlToExcerpt(html, max = 180) {
  const text = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

async function getUserAuthContext(userId) {
  const user = await one(
    `SELECT id, email, display_name, account_status
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [userId]
  );
  if (!user) return null;
  const roles = await many('SELECT role FROM user_roles WHERE user_id = ?', [userId]);
  return {
    id: user.id,
    email: user.email || '',
    displayName: user.display_name || 'Circle user',
    accountStatus: user.account_status || 'active',
    roles: roles.map((r) => r.role),
  };
}

function parseAllowlist(raw) {
  return String(raw || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function canAccessByAllowlist(email) {
  if (!email) return false;
  const allow = parseAllowlist(getServerEnv().adminEmailAllowlist);
  return allow.includes(String(email).toLowerCase());
}

function isAdminDevMode() {
  return Boolean(getServerEnv().adminDevMode);
}

async function isAdminUser(userId) {
  if (!userId) return false;
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
  if (isAdminDevMode()) return true;
  if (canAccessByAllowlist(ctx.email)) return true;
  return ctx.roles.includes('admin') || ctx.roles.includes('superadmin');
}

async function isSuperAdminUser(userId) {
  if (!userId) return false;
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
  if (isAdminDevMode()) return true;
  if (canAccessByAllowlist(ctx.email)) return true;
  return ctx.roles.includes('superadmin');
}

async function userHasSuperadminRole(userId) {
  const row = await one(
    `SELECT 1 AS ok FROM user_roles WHERE user_id = ? AND role = 'superadmin' LIMIT 1`,
    [userId]
  );
  return Boolean(row);
}

/**
 * Non–super-admin actors may not change suspend/logout/profile/delete targets
 * who hold the `superadmin` database role.
 */
async function assertMayMutateUser(actorUserId, targetUserId) {
  if (!(await userHasSuperadminRole(targetUserId))) return;
  if (await isSuperAdminUser(actorUserId)) return;
  const err = new Error('SUPERADMIN_PROTECTED');
  err.code = 'SUPERADMIN_PROTECTED';
  throw err;
}

const PAID_USER_SQL = `EXISTS (SELECT 1 FROM feature_licenses fl WHERE fl.buyer_user_id = users.id)`;

function userSegmentWhere(segment) {
  const s = String(segment || 'all').toLowerCase();
  if (s === 'banned') return `(users.account_status IS DISTINCT FROM 'active')`;
  if (s === 'paid') return PAID_USER_SQL;
  if (s === 'free') return `(users.account_status = 'active' AND NOT (${PAID_USER_SQL}))`;
  if (s === 'flagged') {
    return `EXISTS (SELECT 1 FROM user_admin_flags uaf0 WHERE uaf0.user_id = users.id AND uaf0.cleared_at IS NULL)`;
  }
  return 'TRUE';
}

function mapUserAdminRow(row, roleMap) {
  return {
    userId: row.id,
    displayName: row.display_name || 'Circle user',
    email: row.email || null,
    circleId: row.circle_id || null,
    accountStatus: row.account_status || 'active',
    createdAt: Number(row.created_at || 0),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    mobileFingerprint: row.mobile_fingerprint ? String(row.mobile_fingerprint) : null,
    country: row.country != null ? String(row.country) : null,
    translationLang: row.translation_lang != null ? String(row.translation_lang) : null,
    paid: Boolean(row.paid_flag),
    roles: roleMap.get(row.id) || [],
    flagReason: row.flag_reason != null ? String(row.flag_reason) : null,
    flagCreatedAt: row.flag_created_at != null ? Number(row.flag_created_at) : null,
    flagId: row.flag_id != null ? String(row.flag_id) : null,
  };
}

async function listUsers({ search = '', limit = 50, segment = 'all' } = {}) {
  const safeSearch = String(search || '').trim().toLowerCase();
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100));
  const seg = String(segment || 'all').toLowerCase();
  const validSeg = ['all', 'banned', 'paid', 'free', 'flagged'].includes(seg) ? seg : 'all';
  const segWhere = userSegmentWhere(validSeg);
  const rows = await many(
    `SELECT users.id, users.display_name, users.email, users.circle_id, users.account_status, users.created_at,
            users.avatar_url, users.mobile_fingerprint, users.country, users.translation_lang,
            (${PAID_USER_SQL}) AS paid_flag,
            active_flag.reason AS flag_reason,
            active_flag.created_at AS flag_created_at,
            active_flag.id AS flag_id
     FROM users
     LEFT JOIN LATERAL (
       SELECT f.id, f.reason, f.created_at
       FROM user_admin_flags f
       WHERE f.user_id = users.id AND f.cleared_at IS NULL
       ORDER BY f.created_at DESC
       LIMIT 1
     ) active_flag ON TRUE
     WHERE (${segWhere})
       AND (? = '' OR LOWER(users.display_name) LIKE ? OR LOWER(COALESCE(users.email, '')) LIKE ?
            OR LOWER(COALESCE(users.circle_id, '')) LIKE ?)
     ORDER BY users.created_at DESC
     LIMIT ?`,
    [safeSearch, `%${safeSearch}%`, `%${safeSearch}%`, `%${safeSearch}%`, capped]
  );
  const roleRows = await many('SELECT user_id, role FROM user_roles');
  const roleMap = new Map();
  for (const row of roleRows) {
    if (!roleMap.has(row.user_id)) roleMap.set(row.user_id, []);
    roleMap.get(row.user_id).push(row.role);
  }
  return rows.map((row) => mapUserAdminRow(row, roleMap));
}

async function listSupportQueueAdmin({ limit = 80 } = {}) {
  const lim = Math.max(1, Math.min(Number(limit) || 80, 200));
  const rows = await many(
    `SELECT
        st.chat_id,
        st.user_id,
        u.display_name,
        u.country,
        st.updated_at,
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
        ) AS last_message_text,
        (
          SELECT COUNT(*)::bigint
          FROM messages mu
          WHERE mu.chat_id = st.chat_id
            AND mu.deleted_at IS NULL
            AND mu.sender_id = st.user_id
            AND mu.sender_kind = 'member'
            AND mu.created_at > COALESCE(
              (
                SELECT MAX(ms2.created_at)
                FROM messages ms2
                WHERE ms2.chat_id = st.chat_id
                  AND ms2.deleted_at IS NULL
                  AND ms2.sender_kind IN ('support', 'system')
              ),
              0
            )
        ) AS pending_user_messages
      FROM support_threads st
      JOIN users u ON u.id = st.user_id
      ORDER BY st.updated_at DESC
      LIMIT ?`,
    [lim]
  );
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: String(r.display_name || 'Circle user'),
    chatId: String(r.chat_id),
    country: r.country != null ? String(r.country) : null,
    lastActivityAt: Number(r.updated_at || 0),
    lastMessageText: String(r.last_message_text || ''),
    unreadCount: Number(r.pending_user_messages || 0),
  }));
}

async function getUsersInsights() {
  const paidSql = `EXISTS (SELECT 1 FROM feature_licenses fl WHERE fl.buyer_user_id = users.id)`;
  const countsRow =
    (await one(
      `SELECT
        COUNT(*)::bigint AS total_users,
        COUNT(*) FILTER (WHERE users.account_status = 'active')::bigint AS active_users,
        COUNT(*) FILTER (WHERE users.account_status IS DISTINCT FROM 'active')::bigint AS banned_users,
        COUNT(*) FILTER (WHERE users.account_status = 'active' AND NOT (${paidSql}))::bigint AS free_users,
        COUNT(*) FILTER (WHERE ${paidSql})::bigint AS paid_users,
        COUNT(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM user_admin_flags f WHERE f.user_id = users.id AND f.cleared_at IS NULL
        ))::bigint AS flagged_users
     FROM users`
    )) || {};
  const helpRow = await one(
    `SELECT COUNT(*)::bigint AS c
     FROM support_threads st
     WHERE EXISTS (
       SELECT 1 FROM messages mu
       WHERE mu.chat_id = st.chat_id
         AND mu.deleted_at IS NULL
         AND mu.sender_id = st.user_id
         AND mu.sender_kind = 'member'
         AND mu.created_at > COALESCE(
           (SELECT MAX(ms2.created_at) FROM messages ms2
            WHERE ms2.chat_id = st.chat_id AND ms2.deleted_at IS NULL
              AND ms2.sender_kind IN ('support', 'system')),
           0
         )
     )`
  );
  const topCountries = await many(
    `SELECT TRIM(COALESCE(country, '')) AS key, COUNT(*)::bigint AS c
     FROM users
     WHERE country IS NOT NULL AND TRIM(country) <> ''
     GROUP BY TRIM(COALESCE(country, ''))
     ORDER BY c DESC
     LIMIT 12`
  );
  const topLanguages = await many(
    `SELECT TRIM(COALESCE(translation_lang, '')) AS key, COUNT(*)::bigint AS c
     FROM users
     GROUP BY TRIM(COALESCE(translation_lang, ''))
     ORDER BY c DESC
     LIMIT 12`
  );
  const deviceFromObs = await many(
    `SELECT device_class AS key, COUNT(*)::bigint AS c
     FROM user_device_observations
     WHERE observed_at > ?
     GROUP BY device_class`,
    [Date.now() - 90 * 24 * 3600 * 1000]
  );
  const deviceFromPush = await many(
    `SELECT
        CASE
          WHEN LOWER(TRIM(COALESCE(platform, ''))) IN ('ios', 'android') THEN 'mobile'
          WHEN LOWER(TRIM(COALESCE(platform, ''))) = 'web' THEN 'desktop'
          ELSE 'unknown'
        END AS key,
        COUNT(*)::bigint AS c
     FROM push_device_tokens
     WHERE updated_at > ?
     GROUP BY 1`,
    [Date.now() - 90 * 24 * 3600 * 1000]
  );
  const mergeDevice = () => {
    const m = new Map();
    for (const r of [...deviceFromObs, ...deviceFromPush]) {
      const k = String(r.key || 'unknown').toLowerCase() || 'unknown';
      m.set(k, (m.get(k) || 0) + Number(r.c || 0));
    }
    return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  };
  return {
    totals: {
      users: Number(countsRow?.total_users || 0),
      activeUsers: Number(countsRow?.active_users || 0),
      bannedUsers: Number(countsRow?.banned_users || 0),
      freeUsers: Number(countsRow?.free_users || 0),
      paidUsers: Number(countsRow?.paid_users || 0),
      flaggedUsers: Number(countsRow?.flagged_users || 0),
      helpThreadsOpen: Number(helpRow?.c || 0),
    },
    topCountries: topCountries.map((r) => ({ key: r.key || '', count: Number(r.c || 0) })),
    topLanguages: topLanguages.map((r) => ({ key: r.key || '', count: Number(r.c || 0) })),
    deviceSplit: mergeDevice(),
  };
}

async function flagUserAdmin({ actorUserId, targetUserId, reason }) {
  await assertMayMutateUser(actorUserId, targetUserId);
  const uid = String(targetUserId || '').trim();
  if (!uid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const rs = String(reason || '').trim().slice(0, 2000);
  const id = crypto.randomUUID();
  const t = now();
  await q(
    `INSERT INTO user_admin_flags (id, user_id, reason, created_by, created_at, cleared_at)
     VALUES (?, ?, ?, ?, ?, NULL)`,
    [id, uid, rs || '(no reason)', actorUserId || null, t]
  );
  return { flagId: id, createdAt: t };
}

async function clearUserFlagsAdmin({ actorUserId, targetUserId }) {
  await assertMayMutateUser(actorUserId, targetUserId);
  const uid = String(targetUserId || '').trim();
  if (!uid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const t = now();
  const r = await q(
    `UPDATE user_admin_flags SET cleared_at = ? WHERE user_id = ? AND cleared_at IS NULL`,
    [t, uid]
  );
  return { cleared: Number(r.rowCount || 0) };
}

function validateAdminSeedPassword(password) {
  const p = String(password || '');
  if (p.length < 8) return false;
  if (!/[a-z]/.test(p)) return false;
  if (!/[A-Z]/.test(p)) return false;
  if (!/\d/.test(p)) return false;
  if (!/[^A-Za-z0-9]/.test(p)) return false;
  return true;
}

async function createAdminUser({ actorUserId, displayName, email, password }) {
  const actorIsSuper = await isSuperAdminUser(actorUserId);
  if (!actorIsSuper) {
    const err = new Error('superadmin_required');
    err.code = 'superadmin_required';
    throw err;
  }
  const name = String(displayName || '').trim().slice(0, 64);
  const emailNorm = String(email || '').trim().toLowerCase();
  const pwd = String(password || '');
  if (name.length < 2) {
    const e = new Error('BAD_DISPLAY_NAME');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    const e = new Error('BAD_EMAIL');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  if (!validateAdminSeedPassword(pwd)) {
    const e = new Error('BAD_PASSWORD');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const dup = await one('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [emailNorm]);
  if (dup?.id) {
    const e = new Error('EMAIL_TAKEN');
    e.code = 'DUPLICATE_EMAIL';
    throw e;
  }
  const userId = crypto.randomUUID();
  const circleId = await allocateCircleId();
  const ts = now();
  await q(
    `INSERT INTO users (
      id, display_name, created_at, circle_id, email, password_hash, is_verified, account_status,
      profile_completed, onboarding_completed, gender
    ) VALUES (?, ?, ?, ?, ?, ?, 1, 'active', 1, 1, 'other')`,
    [userId, name, ts, circleId, emailNorm, bcrypt.hashSync(pwd, 12)]
  );
  await q(
    `INSERT INTO user_roles (user_id, role, granted_by, granted_at)
     VALUES (?, 'admin', ?, ?)
     ON CONFLICT (user_id, role) DO UPDATE SET granted_by = EXCLUDED.granted_by, granted_at = EXCLUDED.granted_at`,
    [userId, actorUserId || null, ts]
  );
  return {
    userId,
    displayName: name,
    email: emailNorm,
    circleId,
    role: 'admin',
  };
}

async function listCirclesAdmin({ search = '', limit = 100 } = {}) {
  const safeSearch = String(search || '').trim().toLowerCase();
  const capped = Math.max(1, Math.min(Number(limit) || 100, 200));
  return many(
    `SELECT c.id, c.slug, c.title, c.chat_id, c.sort_order, c.icon_url, c.banner_url, c.rules_text, c.member_count, c.created_at,
            (
              SELECT COUNT(*)
              FROM circle_admin_bindings cab
              WHERE cab.circle_id = c.id
            )::BIGINT AS admin_count
     FROM circles c
     WHERE (? = '' OR LOWER(c.id) LIKE ? OR LOWER(c.slug) LIKE ? OR LOWER(c.title) LIKE ?)
     ORDER BY sort_order ASC, created_at DESC
     LIMIT ?`,
    [safeSearch, `%${safeSearch}%`, `%${safeSearch}%`, `%${safeSearch}%`, capped]
  );
}

async function listCircleAdminsAdmin(circleId) {
  const safeCircleId = String(circleId || '').trim();
  if (!safeCircleId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  return many(
    `SELECT cab.circle_id, cab.user_id, cab.badge_label, cab.created_at, cab.granted_by_user_id,
            u.display_name, u.email, u.avatar_url, u.account_status
     FROM circle_admin_bindings cab
     JOIN users u ON u.id = cab.user_id
     WHERE cab.circle_id = ?
     ORDER BY cab.created_at DESC`,
    [safeCircleId]
  );
}

async function listCircleAdminCandidatesAdmin({ circleId, search = '', limit = 80 }) {
  const safeCircleId = String(circleId || '').trim();
  if (!safeCircleId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const safeSearch = String(search || '').trim().toLowerCase();
  const capped = Math.max(1, Math.min(Number(limit) || 80, 200));
  return many(
    `SELECT u.id AS user_id, u.display_name, u.email, u.avatar_url, u.account_status, u.circle_id,
            CASE WHEN cab.user_id IS NULL THEN 0 ELSE 1 END AS is_bound_admin,
            COALESCE(cab.badge_label, 'Circle Admin') AS badge_label
     FROM users u
     LEFT JOIN circle_admin_bindings cab
       ON cab.user_id = u.id
      AND cab.circle_id = ?
     WHERE (? = '' OR LOWER(COALESCE(u.display_name, '')) LIKE ? OR LOWER(COALESCE(u.email, '')) LIKE ? OR LOWER(COALESCE(u.circle_id, '')) LIKE ?)
       AND NOT EXISTS (
         SELECT 1
         FROM user_roles ur
         WHERE ur.user_id = u.id
           AND ur.role IN ('admin', 'superadmin')
       )
     ORDER BY is_bound_admin DESC, u.created_at DESC
     LIMIT ?`,
    [safeCircleId, safeSearch, `%${safeSearch}%`, `%${safeSearch}%`, `%${safeSearch}%`, capped]
  );
}

async function bindCircleAdmin({
  actorUserId,
  circleId,
  userId,
  badgeLabel = 'Circle Admin',
}) {
  const actorIsSuper = await isSuperAdminUser(actorUserId);
  if (!actorIsSuper) {
    const err = new Error('superadmin_required');
    err.code = 'superadmin_required';
    throw err;
  }
  const safeCircleId = String(circleId || '').trim();
  const safeUserId = String(userId || '').trim();
  const safeBadge = String(badgeLabel || 'Circle Admin').trim().slice(0, 32) || 'Circle Admin';
  if (!safeCircleId || !safeUserId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const circle = await one('SELECT id FROM circles WHERE id = ? LIMIT 1', [safeCircleId]);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const target = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [safeUserId]);
  if (!target) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await q(
    `INSERT INTO circle_admin_bindings (circle_id, user_id, badge_label, granted_by_user_id, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (circle_id, user_id) DO UPDATE SET
      badge_label = EXCLUDED.badge_label,
      granted_by_user_id = EXCLUDED.granted_by_user_id,
      created_at = EXCLUDED.created_at`,
    [safeCircleId, safeUserId, safeBadge, actorUserId || null, now()]
  );
  return one(
    `SELECT cab.circle_id, cab.user_id, cab.badge_label, cab.created_at, cab.granted_by_user_id,
            u.display_name, u.email, u.avatar_url, u.account_status
     FROM circle_admin_bindings cab
     JOIN users u ON u.id = cab.user_id
     WHERE cab.circle_id = ? AND cab.user_id = ?
     LIMIT 1`,
    [safeCircleId, safeUserId]
  );
}

async function unbindCircleAdmin({ actorUserId, circleId, userId }) {
  const actorIsSuper = await isSuperAdminUser(actorUserId);
  if (!actorIsSuper) {
    const err = new Error('superadmin_required');
    err.code = 'superadmin_required';
    throw err;
  }
  const safeCircleId = String(circleId || '').trim();
  const safeUserId = String(userId || '').trim();
  if (!safeCircleId || !safeUserId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await q('DELETE FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ?', [safeCircleId, safeUserId]);
  return { ok: true };
}

function normalizeCircleSlug(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/--+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function normalizeCircleTitle(raw) {
  const title = String(raw || '').trim().slice(0, 80);
  return title || 'Untitled Circle';
}

async function createCircleAdmin({ id, slug, title, sortOrder, iconUrl, bannerUrl, rulesText }) {
  const safeSlug = normalizeCircleSlug(slug || id || title);
  if (!safeSlug) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const safeId = normalizeCircleSlug(id || safeSlug);
  const safeTitle = normalizeCircleTitle(title || safeSlug);
  const safeSortOrder = Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : 1000;
  const safeChatId = `circle-${safeId}`;
  const ts = now();
  await q(
    `INSERT INTO chats (id, title, created_at)
     VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`,
    [safeChatId, safeTitle, ts]
  );
  await q(
    `INSERT INTO circles (id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
     ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      title = EXCLUDED.title,
      chat_id = EXCLUDED.chat_id,
      sort_order = EXCLUDED.sort_order,
      icon_url = EXCLUDED.icon_url,
      banner_url = EXCLUDED.banner_url,
      rules_text = EXCLUDED.rules_text`,
    [
      safeId,
      safeSlug,
      safeTitle,
      safeChatId,
      safeSortOrder,
      iconUrl ? String(iconUrl).trim().slice(0, 2048) : null,
      bannerUrl ? String(bannerUrl).trim().slice(0, 2048) : null,
      rulesText ? String(rulesText).trim().slice(0, 4000) : null,
      ts,
    ]
  );
  return one(
    `SELECT id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at
     FROM circles WHERE id = ? LIMIT 1`,
    [safeId]
  );
}

async function assertCreatorVerified(userId) {
  const row = await one(`SELECT creator_verified FROM users WHERE id = ? LIMIT 1`, [userId]);
  if (!row || Number(row.creator_verified || 0) !== 1) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
}

async function createCircleAsCreator({ actorUserId, id, slug, title, sortOrder, iconUrl, bannerUrl, rulesText }) {
  await assertCreatorVerified(actorUserId);
  const created = await createCircleAdmin({ id, slug, title, sortOrder, iconUrl, bannerUrl, rulesText });
  const circleId = String(created?.id || '').trim();
  if (circleId) {
    await q(
      `INSERT INTO circle_admin_bindings (circle_id, user_id, badge_label, granted_by_user_id, created_at)
       VALUES (?, ?, 'Creator', ?, ?)
       ON CONFLICT (circle_id, user_id) DO NOTHING`,
      [circleId, actorUserId, actorUserId, now()]
    );
  }
  return created;
}

const STUDIO_PUBLIC_RESERVED_SLUGS = new Set([
  'admin',
  'circle',
  'studio',
  'support',
  'help',
  'api',
  'ghost',
  'rivenn',
  'explore',
  'mart',
  'chats',
  'main',
]);

function mapWizardSafetyToAge(safety) {
  if (safety === '18plus') return '18plus';
  if (safety === 'mature') return 'mature';
  return 'none';
}

async function isCircleSlugAvailable(slugRaw) {
  const slug = normalizeCircleSlug(slugRaw);
  if (!slug || slug.length < 3) {
    return { ok: false, reason: 'Handle must be at least 3 characters.' };
  }
  if (STUDIO_PUBLIC_RESERVED_SLUGS.has(slug)) {
    return { ok: false, reason: 'That handle is reserved on Circle.' };
  }
  const taken = await one('SELECT 1 AS ok FROM circles WHERE slug = ? LIMIT 1', [slug]);
  if (taken) {
    return { ok: false, reason: `@${slug}.circle is already taken.` };
  }
  return { ok: true, slug };
}

async function countUserAdminCircles(userId) {
  const row = await one(
    `SELECT COUNT(*)::bigint AS c FROM circle_admin_bindings WHERE user_id = ?`,
    [userId]
  );
  return Number(row?.c || 0);
}

async function listUserAdminCircles(actorUserId, { limit = 80 } = {}) {
  const cap = Math.max(1, Math.min(Number(limit) || 80, 150));
  return many(
    `SELECT c.id, c.slug, c.title, c.chat_id, c.sort_order, c.icon_url, c.banner_url, c.rules_text, c.member_count, c.created_at,
            cab.badge_label, cab.created_at AS assigned_at
       FROM circle_admin_bindings cab
       JOIN circles c ON c.id = cab.circle_id
      WHERE cab.user_id = ?
      ORDER BY cab.created_at DESC
      LIMIT ?`,
    [actorUserId, cap]
  );
}

async function publishPublicCircleFromStudio({
  actorUserId,
  slug,
  name,
  info,
  about,
  iconUrl,
  safety = 'standard',
  ghostEnabled = true,
}) {
  const check = await isCircleSlugAvailable(slug);
  if (!check.ok) {
    const safeSlug = normalizeCircleSlug(slug);
    const existing = await one(
      `SELECT c.id, c.slug, c.title, c.chat_id, c.sort_order, c.icon_url, c.banner_url, c.rules_text, c.member_count, c.created_at
         FROM circles c
         INNER JOIN circle_admin_bindings cab ON cab.circle_id = c.id
        WHERE c.slug = ? AND cab.user_id = ?
        LIMIT 1`,
      [safeSlug, actorUserId]
    );
    if (existing) return existing;
    const err = new Error('SLUG_UNAVAILABLE');
    err.code = 'SLUG_UNAVAILABLE';
    err.reason = check.reason;
    throw err;
  }
  const owned = await countUserAdminCircles(actorUserId);
  if (owned >= 20) {
    const err = new Error('LIMIT_REACHED');
    err.code = 'LIMIT_REACHED';
    throw err;
  }

  const safeSlug = check.slug;
  const infoLine = String(info || '').trim();
  const aboutText = String(about || '').trim();
  const rulesText = [infoLine, aboutText].filter(Boolean).join('\n\n').slice(0, 4000) || null;

  const created = await createCircleAdmin({
    id: safeSlug,
    slug: safeSlug,
    title: normalizeCircleTitle(name || safeSlug),
    iconUrl: iconUrl || null,
    rulesText,
  });
  const circleId = String(created?.id || '').trim();
  if (!circleId) {
    const err = new Error('CREATE_FAILED');
    err.code = 'CREATE_FAILED';
    throw err;
  }

  await circleRegistryService.ensureRegistryForCircle(circleId, {
    ownerUserId: actorUserId,
    ageRestriction: mapWizardSafetyToAge(safety),
  });

  await q(
    `INSERT INTO circle_admin_bindings (circle_id, user_id, badge_label, granted_by_user_id, created_at)
     VALUES (?, ?, 'Founder', ?, ?)
     ON CONFLICT (circle_id, user_id) DO UPDATE SET badge_label = EXCLUDED.badge_label`,
    [circleId, actorUserId, actorUserId, now()]
  );

  const circleCertificateLetterService = require('./circleCertificateLetterService');
  const letterBody = await circleCertificateLetterService.generateStudioCertificateLetter({
    name: normalizeCircleTitle(name || safeSlug),
    slug: safeSlug,
    info: infoLine,
    about: aboutText,
    safety,
    ghostEnabled,
  });

  const certificate = await circleRegistryService.issueCertificate({
    circleId,
    status: 'approved',
    actorUserId,
    reviewNotes: ghostEnabled ? 'Public Circle Studio · Ghost enabled' : 'Public Circle Studio',
    signedByFounder: 'ACO Network',
    signedByCofounder: 'Circle Platform',
    platformLiabilityPct: 0,
    adminLiabilityPct: 0,
    letterBodyJson: letterBody,
  });

  await circleSpaceService.joinCircle(actorUserId, circleId);

  try {
    const circleCatalogService = require('./circleCatalogService');
    await circleCatalogService.ensureCircleDropsManagerInstall(actorUserId, {
      circleId,
      slug: safeSlug,
      title: normalizeCircleTitle(name || safeSlug),
    });
  } catch (e) {
    console.warn('[circle drops manager install]', e?.message || e);
  }

  return { ...created, certificate };
}

async function listCreatorAssignedCircles(actorUserId, { limit = 80 } = {}) {
  await assertCreatorVerified(actorUserId);
  const cap = Math.max(1, Math.min(Number(limit) || 80, 150));
  return many(
    `SELECT c.id, c.slug, c.title, c.chat_id, c.sort_order, c.icon_url, c.banner_url, c.rules_text, c.member_count, c.created_at,
            cab.badge_label, cab.created_at AS assigned_at
       FROM circle_admin_bindings cab
       JOIN circles c ON c.id = cab.circle_id
      WHERE cab.user_id = ?
      ORDER BY cab.created_at DESC
      LIMIT ?`,
    [actorUserId, cap]
  );
}

async function updateAssignedCircleAsCreator(actorUserId, circleId, patch = {}) {
  await assertCreatorVerified(actorUserId);
  const safeCircleId = String(circleId || '').trim();
  if (!safeCircleId) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const binding = await one(
    `SELECT 1 AS ok FROM circle_admin_bindings WHERE user_id = ? AND circle_id = ? LIMIT 1`,
    [actorUserId, safeCircleId]
  );
  if (!binding) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  return updateCircleAdmin(safeCircleId, patch);
}

async function updateCircleAdmin(circleId, patch = {}) {
  const key = String(circleId || '').trim();
  if (!key || key === 'main') {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const current = await one(
    `SELECT id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text
     FROM circles WHERE id = ? OR slug = ? LIMIT 1`,
    [key, key]
  );
  if (!current) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const sets = [];
  const params = [];
  if (patch.slug !== undefined) {
    const safe = normalizeCircleSlug(patch.slug);
    if (!safe) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    sets.push('slug = ?');
    params.push(safe);
  }
  if (patch.title !== undefined) {
    sets.push('title = ?');
    params.push(normalizeCircleTitle(patch.title));
  }
  if (patch.sortOrder !== undefined) {
    const n = Number(patch.sortOrder);
    if (!Number.isFinite(n)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    sets.push('sort_order = ?');
    params.push(n);
  }
  if (patch.iconUrl !== undefined) {
    sets.push('icon_url = ?');
    params.push(patch.iconUrl ? String(patch.iconUrl).trim().slice(0, 2048) : null);
  }
  if (patch.bannerUrl !== undefined) {
    sets.push('banner_url = ?');
    params.push(patch.bannerUrl ? String(patch.bannerUrl).trim().slice(0, 2048) : null);
  }
  if (patch.rulesText !== undefined) {
    sets.push('rules_text = ?');
    params.push(patch.rulesText ? String(patch.rulesText).trim().slice(0, 4000) : null);
  }
  if (sets.length) {
    params.push(current.id);
    await q(`UPDATE circles SET ${sets.join(', ')} WHERE id = ?`, params);
  }
  return one(
    `SELECT id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at
     FROM circles WHERE id = ? LIMIT 1`,
    [current.id]
  );
}

async function deleteCircleAdmin(circleId) {
  const key = String(circleId || '').trim();
  if (!key || key === 'main') {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const current = await one(`SELECT id, chat_id FROM circles WHERE id = ? OR slug = ? LIMIT 1`, [key, key]);
  if (!current) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await q('DELETE FROM circles WHERE id = ?', [current.id]);
  await q('DELETE FROM chats WHERE id = ?', [current.chat_id]);
  return { deleted: true, circleId: current.id };
}

/**
 * Recent media stored in DB: chat attachments, feed videos, circle post images/videos.
 */
async function listMediaArtifacts({ limit = 100 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 100, 200));
  const [msgRows, feedRows, postRows] = await Promise.all([
    many(
      `SELECT m.id, m.chat_id, m.sender_id, m.type, m.media_url, m.thumbnail_url, m.mime_type,
              m.duration_ms, m.width, m.height, m.created_at, u.display_name AS author_display
         FROM messages m
         LEFT JOIN users u ON u.id = m.sender_id
        WHERE m.deleted_at IS NULL
          AND m.media_url IS NOT NULL
          AND TRIM(m.media_url) <> ''
        ORDER BY m.created_at DESC
        LIMIT ?`,
      [cap]
    ),
    many(
      `SELECT fp.id, fp.author_user_id, fp.kind, fp.media_url, fp.title, fp.created_at, u.display_name AS author_display
         FROM feed_posts fp
         LEFT JOIN users u ON u.id = fp.author_user_id
        WHERE fp.media_url IS NOT NULL
          AND TRIM(fp.media_url) <> ''
        ORDER BY fp.created_at DESC
        LIMIT ?`,
      [cap]
    ),
    many(
      `SELECT p.id, p.circle_id, p.author_user_id, p.image_url, p.video_url, p.text, p.created_at, u.display_name AS author_display
         FROM posts p
         LEFT JOIN users u ON u.id = p.author_user_id
        WHERE COALESCE(NULLIF(TRIM(p.video_url), ''), NULLIF(TRIM(p.image_url), '')) IS NOT NULL
        ORDER BY p.created_at DESC
        LIMIT ?`,
      [cap]
    ),
  ]);

  const out = [];

  for (const r of msgRows) {
    out.push({
      source: 'chat_message',
      id: String(r.id),
      contextId: r.chat_id != null ? String(r.chat_id) : null,
      authorUserId: r.sender_id != null ? String(r.sender_id) : null,
      authorDisplayName: r.author_display ? String(r.author_display) : null,
      kind: String(r.type || 'media'),
      primaryUrl: String(r.media_url || ''),
      thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : null,
      mimeType: r.mime_type ? String(r.mime_type) : null,
      durationMs: r.duration_ms != null ? Number(r.duration_ms) : null,
      width: r.width != null ? Number(r.width) : null,
      height: r.height != null ? Number(r.height) : null,
      caption: null,
      createdAt: Number(r.created_at || 0),
    });
  }

  for (const r of feedRows) {
    out.push({
      source: 'feed_post',
      id: String(r.id),
      contextId: null,
      authorUserId: r.author_user_id != null ? String(r.author_user_id) : null,
      authorDisplayName: r.author_display ? String(r.author_display) : null,
      kind: String(r.kind || 'post'),
      primaryUrl: String(r.media_url || ''),
      thumbnailUrl: null,
      mimeType: null,
      durationMs: null,
      width: null,
      height: null,
      caption: r.title ? String(r.title) : null,
      createdAt: Number(r.created_at || 0),
    });
  }

  for (const r of postRows) {
    const video = r.video_url && String(r.video_url).trim();
    const image = r.image_url && String(r.image_url).trim();
    const primary = video || image || '';
    out.push({
      source: 'circle_post',
      id: String(r.id),
      contextId: r.circle_id != null ? String(r.circle_id) : null,
      authorUserId: r.author_user_id != null ? String(r.author_user_id) : null,
      authorDisplayName: r.author_display ? String(r.author_display) : null,
      kind: video ? 'video' : 'image',
      primaryUrl: primary,
      thumbnailUrl: video && image ? image : null,
      mimeType: null,
      durationMs: null,
      width: null,
      height: null,
      caption: r.text ? String(r.text).slice(0, 200) : null,
      createdAt: Number(r.created_at || 0),
    });
  }

  out.sort((a, b) => b.createdAt - a.createdAt);
  return out.slice(0, cap);
}

function mediaBucketFromMessage(type, mimeType) {
  const t = String(type || '').toLowerCase();
  if (t === 'voice') return 'voice';
  if (t === 'video') return 'video';
  if (t === 'image') return 'images';
  const m = String(mimeType || '').toLowerCase();
  if (m.startsWith('audio/')) return 'voice';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('image/')) return 'images';
  return 'images';
}

async function deleteR2Urls(urls) {
  for (const raw of urls) {
    const u = typeof raw === 'string' ? raw.trim() : '';
    if (!u) continue;
    try {
      await r2Presign.deleteObjectByPublicUrl(u);
    } catch (e) {
      console.warn('[admin][media] r2 delete failed', e instanceof Error ? e.message : e);
    }
  }
}

function parseMediaFileId(fileId) {
  const s = String(fileId || '').trim();
  const m = s.match(/^(chat_message|feed_post|circle_post):(.+)$/);
  if (!m) return null;
  return { source: m[1], id: m[2] };
}

/**
 * Admin removes stored media: deletes R2 objects when URLs are present, then updates or removes DB rows.
 */
async function deleteMediaArtifact({ fileId }) {
  const parsed = parseMediaFileId(fileId);
  if (!parsed) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const { source, id } = parsed;

  if (source === 'chat_message') {
    const row = await one(
      `SELECT id, media_url, thumbnail_url FROM messages WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
      [id]
    );
    if (!row) {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    await deleteR2Urls([row.media_url, row.thumbnail_url]);
    await q('DELETE FROM messages WHERE id = ?', [id]);
    return { source, id, removed: 'message' };
  }

  if (source === 'feed_post') {
    const row = await one(`SELECT id, media_url FROM feed_posts WHERE id = ? LIMIT 1`, [id]);
    if (!row || !String(row.media_url || '').trim()) {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    await deleteR2Urls([row.media_url]);
    await q(`UPDATE feed_posts SET media_url = NULL, kind = CASE WHEN kind = 'video' THEN 'post' ELSE kind END WHERE id = ?`, [id]);
    return { source, id, removed: 'feed_media' };
  }

  if (source === 'circle_post') {
    const row = await one(`SELECT id, image_url, video_url FROM posts WHERE id = ? LIMIT 1`, [id]);
    if (!row) {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    const urls = [row.image_url, row.video_url].filter((u) => typeof u === 'string' && u.trim());
    if (!urls.length) {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    await deleteR2Urls(urls);
    await q('UPDATE posts SET image_url = NULL, video_url = NULL WHERE id = ?', [id]);
    return { source, id, removed: 'drop_media' };
  }

  const err = new Error('BAD_REQUEST');
  err.code = 'BAD_REQUEST';
  throw err;
}

/**
 * Privacy-safe media index: no URLs or thumbnails returned (metadata only).
 * `approxStoredBytes` is DB string length (URL text), not decoded object bytes.
 */
async function listMediaMetadata({ limit = 100 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 100, 200));
  const [msgRows, feedRows, postRows] = await Promise.all([
    many(
      `SELECT m.id, m.chat_id, m.sender_id, m.type, m.created_at, m.mime_type, m.duration_ms, m.width, m.height,
              (COALESCE(octet_length(trim(m.media_url)), 0) + COALESCE(octet_length(trim(m.thumbnail_url)), 0))::bigint AS approx_stored_bytes
         FROM messages m
        WHERE m.deleted_at IS NULL
          AND m.media_url IS NOT NULL
          AND TRIM(m.media_url) <> ''
        ORDER BY m.created_at DESC
        LIMIT ?`,
      [cap]
    ),
    many(
      `SELECT fp.id, fp.author_user_id, fp.kind, fp.created_at, fp.title,
              COALESCE(octet_length(trim(fp.media_url)), 0)::bigint AS approx_stored_bytes
         FROM feed_posts fp
        WHERE fp.media_url IS NOT NULL
          AND TRIM(fp.media_url) <> ''
        ORDER BY fp.created_at DESC
        LIMIT ?`,
      [cap]
    ),
    many(
      `SELECT p.id, p.circle_id, p.author_user_id, p.created_at,
              CASE WHEN COALESCE(NULLIF(TRIM(p.video_url), ''), '') <> '' THEN 'video' ELSE 'image' END AS kind,
              COALESCE(octet_length(COALESCE(NULLIF(TRIM(p.video_url), ''), NULLIF(TRIM(p.image_url), ''))), 0)::bigint AS approx_stored_bytes
         FROM posts p
        WHERE COALESCE(NULLIF(TRIM(p.video_url), ''), NULLIF(TRIM(p.image_url), '')) IS NOT NULL
        ORDER BY p.created_at DESC
        LIMIT ?`,
      [cap]
    ),
  ]);

  const out = [];
  const scan = 'not_configured';
  const region = 'object_storage';

  for (const r of msgRows) {
    const mediaType = String(r.type || 'unknown');
    out.push({
      fileId: `chat_message:${r.id}`,
      ownerUserId: r.sender_id != null ? String(r.sender_id) : null,
      mediaType,
      bucket: mediaBucketFromMessage(r.type, r.mime_type),
      approxStoredBytes: Number(r.approx_stored_bytes || 0),
      uploadDate: Number(r.created_at || 0),
      linkedTo: `chat:${r.chat_id != null ? String(r.chat_id) : '—'}`,
      safetyScanStatus: scan,
      storageRegion: region,
    });
  }
  for (const r of feedRows) {
    const kind = String(r.kind || 'post').toLowerCase();
    out.push({
      fileId: `feed_post:${r.id}`,
      ownerUserId: r.author_user_id != null ? String(r.author_user_id) : null,
      mediaType: kind,
      bucket: kind === 'video' ? 'video' : 'images',
      approxStoredBytes: Number(r.approx_stored_bytes || 0),
      uploadDate: Number(r.created_at || 0),
      linkedTo: `feed:${String(r.title || r.id).slice(0, 48)}`,
      safetyScanStatus: scan,
      storageRegion: region,
    });
  }
  for (const r of postRows) {
    const kind = String(r.kind || 'post').toLowerCase();
    out.push({
      fileId: `circle_post:${r.id}`,
      ownerUserId: r.author_user_id != null ? String(r.author_user_id) : null,
      mediaType: kind,
      bucket: kind === 'video' ? 'video' : 'images',
      approxStoredBytes: Number(r.approx_stored_bytes || 0),
      uploadDate: Number(r.created_at || 0),
      linkedTo: `drop:circle=${r.circle_id != null ? String(r.circle_id) : '—'}`,
      safetyScanStatus: scan,
      storageRegion: region,
    });
  }

  out.sort((a, b) => b.uploadDate - a.uploadDate);
  return out.slice(0, cap);
}

async function getSystemHealthSummary() {
  const env = getServerEnv();
  let databaseOk = false;
  try {
    const row = await one('SELECT 1::int AS ok');
    databaseOk = Boolean(row?.ok === 1);
  } catch {
    databaseOk = false;
  }
  let dbHost = 'unknown';
  try {
    const u = new URL(env.databaseUrl || 'about:blank');
    dbHost = u.hostname || 'unknown';
  } catch {
    /* ignore */
  }
  return {
    ok: true,
    timestamp: Date.now(),
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    database: { ok: databaseOk, host: dbHost },
    r2: { configured: r2Presign.isR2Configured() },
    translationService: { configured: Boolean(env.deepseek.apiKey) },
    companionAi: { configured: Boolean(env.deepseek.apiKey) },
    websocket: { mode: 'socket.io', sharesHttpPort: true, port: env.port },
    queues: { status: 'not_wired', detail: 'Background job queue not configured.' },
    errors: { note: 'Connect log drain (e.g. Axiom, Datadog) for error spikes.' },
  };
}

async function grantRole({ actorUserId, userId, role }) {
  const safeRole = role === 'admin' || role === 'superadmin' ? role : null;
  if (!safeRole) {
    const err = new Error('BAD_ROLE');
    err.code = 'BAD_ROLE';
    throw err;
  }
  await q(
    `INSERT INTO user_roles (user_id, role, granted_by, granted_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (user_id, role)
     DO UPDATE SET granted_by = EXCLUDED.granted_by, granted_at = EXCLUDED.granted_at`,
    [userId, safeRole, actorUserId, now()]
  );
}

async function revokeRole({ userId, role }) {
  const safeRole = role === 'admin' || role === 'superadmin' ? role : null;
  if (!safeRole) {
    const err = new Error('BAD_ROLE');
    err.code = 'BAD_ROLE';
    throw err;
  }
  await q('DELETE FROM user_roles WHERE user_id = ? AND role = ?', [userId, safeRole]);
}

async function forceLogoutUser(actorUserId, userId) {
  await assertMayMutateUser(actorUserId, userId);
  await q('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
}

async function setAccountStatus(actorUserId, userId, status) {
  await assertMayMutateUser(actorUserId, userId);
  const safe = status === 'suspended' ? 'suspended' : 'active';
  await q('UPDATE users SET account_status = ? WHERE id = ?', [safe, userId]);
}

async function updateUserProfile({ actorUserId, targetUserId, email, displayName, mobileFingerprint }) {
  await assertMayMutateUser(actorUserId, targetUserId);
  const existing = await one(
    `SELECT id, email, display_name, mobile_fingerprint FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (!existing) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const updates = [];
  const params = [];
  if (email !== undefined) {
    const raw = String(email ?? '').trim().toLowerCase();
    const nextEmail = raw === '' ? null : raw;
    const prev = existing.email ? String(existing.email).trim().toLowerCase() : '';
    if (nextEmail && nextEmail !== prev) {
      const taken = await one(
        `SELECT id FROM users WHERE email IS NOT NULL AND LOWER(TRIM(email)) = ? AND id != ? LIMIT 1`,
        [nextEmail, targetUserId]
      );
      if (taken) {
        const err = new Error('DUPLICATE_EMAIL');
        err.code = 'DUPLICATE_EMAIL';
        throw err;
      }
    }
    updates.push('email = ?');
    params.push(nextEmail);
  }
  if (displayName !== undefined) {
    const dn = String(displayName || '').trim().slice(0, 120) || 'Circle user';
    updates.push('display_name = ?');
    params.push(dn);
  }
  if (mobileFingerprint !== undefined) {
    const mf = String(mobileFingerprint ?? '').trim().slice(0, 256);
    updates.push('mobile_fingerprint = ?');
    params.push(mf === '' ? null : mf);
  }
  if (updates.length === 0) return { changed: false };
  params.push(targetUserId);
  await q(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
  return { changed: true };
}

async function deleteUserAccount({ actorUserId, targetUserId }) {
  if (String(actorUserId) === String(targetUserId)) {
    const err = new Error('CANNOT_DELETE_SELF');
    err.code = 'CANNOT_DELETE_SELF';
    throw err;
  }
  await assertMayMutateUser(actorUserId, targetUserId);
  const row = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [targetUserId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await q('DELETE FROM users WHERE id = ?', [targetUserId]);
}

async function listModerationReports({ status = 'pending', limit = 50 }) {
  const safeStatus = String(status || '').trim();
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100));
  return many(
    `SELECT id, reporter_user_id, target_type, target_id, reason, reason_code, details, status, created_at
     FROM moderation_reports
     WHERE (? = '' OR status = ?)
     ORDER BY
       CASE WHEN ? = 'pending' AND status = 'pending' THEN
         CASE COALESCE(reason_code, '')
           WHEN 'violence' THEN 1 WHEN 'explicit' THEN 2 WHEN 'harassment' THEN 3
           WHEN 'scam' THEN 4 WHEN 'misinformation' THEN 5 WHEN 'copyright' THEN 6
           WHEN 'spam' THEN 8 ELSE 20 END
       ELSE 99 END,
       created_at DESC
     LIMIT ?`,
    [safeStatus, safeStatus, safeStatus, capped]
  );
}

async function updateModerationReport(reportId, status) {
  const safe = status === 'resolved' || status === 'rejected' ? status : 'pending';
  await q('UPDATE moderation_reports SET status = ? WHERE id = ?', [safe, reportId]);
}

async function getConfig(key, fallback) {
  const row = await one('SELECT value_json FROM app_config WHERE key = ? LIMIT 1', [key]);
  return parseJson(row?.value_json, fallback);
}

async function setConfig({ key, value, actorUserId }) {
  await q(
    `INSERT INTO app_config (key, value_json, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (key)
     DO UPDATE SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
    [key, JSON.stringify(value || {}), actorUserId || null, now()]
  );
}

async function getDashboardCounts() {
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const [users, reports, events, drops, activeUsers, aiPending] = await Promise.all([
    one('SELECT COUNT(*)::int AS c FROM users'),
    one('SELECT COUNT(*)::int AS c FROM moderation_reports WHERE status = ?', ['pending']),
    one('SELECT COUNT(*)::int AS c FROM analytics_events WHERE created_at > ?', [dayAgo]),
    one('SELECT COUNT(*)::int AS c FROM posts WHERE created_at > ?', [dayAgo]),
    one(
      `SELECT COUNT(DISTINCT user_id)::int AS c FROM analytics_events WHERE created_at > ? AND user_id IS NOT NULL`,
      [dayAgo]
    ),
    one(`SELECT COUNT(*)::int AS c FROM drops_ai_review_queue WHERE status = ?`, ['pending']),
  ]);
  return {
    users: Number(users?.c || 0),
    pendingReports: Number(reports?.c || 0),
    events24h: Number(events?.c || 0),
    drops24h: Number(drops?.c || 0),
    activeUsersToday: Number(activeUsers?.c || 0),
    aiReviewPending: Number(aiPending?.c || 0),
  };
}

async function getFunnelMetrics() {
  const [signups, sessions, drops, reports] = await Promise.all([
    one('SELECT COUNT(*)::int AS c FROM users WHERE created_at > ?', [Date.now() - 7 * 24 * 60 * 60 * 1000]),
    one('SELECT COUNT(*)::int AS c FROM refresh_tokens WHERE created_at > ?', [
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ]),
    one('SELECT COUNT(*)::int AS c FROM posts WHERE created_at > ?', [Date.now() - 7 * 24 * 60 * 60 * 1000]),
    one('SELECT COUNT(*)::int AS c FROM moderation_reports WHERE created_at > ?', [
      Date.now() - 7 * 24 * 60 * 60 * 1000,
    ]),
  ]);
  return {
    window: '7d',
    signups: Number(signups?.c || 0),
    activeSessions: Number(sessions?.c || 0),
    dropsCreated: Number(drops?.c || 0),
    reportsCreated: Number(reports?.c || 0),
  };
}

async function listAuditLogs({ limit = 100 }) {
  const capped = Math.max(1, Math.min(Number(limit) || 100, 200));
  return many(
    `SELECT id, actor_user_id, action, target_type, target_id, metadata_json, trace_id, created_at
     FROM admin_audit_logs
     ORDER BY created_at DESC
     LIMIT ?`,
    [capped]
  );
}

async function listDropsModerationQueue({ limit = 80 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 80, 200));
  return many(
    `SELECT p.id, p.author_user_id, p.text, p.post_type, p.moderation_state, p.reach_state, p.visibility_score,
            p.ai_risk_score, p.view_count, p.created_at, p.image_url, p.video_url,
            u.display_name AS author_display_name,
            (SELECT COUNT(*)::int FROM moderation_reports mr
              WHERE mr.target_type = 'post' AND mr.target_id = p.id AND mr.status = 'pending') AS pending_reports
     FROM posts p
     JOIN users u ON u.id = p.author_user_id
     WHERE p.moderation_state IN ('review', 'blocked') OR p.reach_state <> 'normal'
     ORDER BY pending_reports DESC, p.created_at DESC
     LIMIT ?`,
    [cap]
  );
}

async function adminUpdateDrop({
  postId,
  moderationState,
  reachState,
}) {
  const sets = [];
  const params = [];
  if (moderationState === 'ok' || moderationState === 'review' || moderationState === 'blocked') {
    sets.push('moderation_state = ?');
    params.push(moderationState);
  }
  if (reachState === 'normal' || reachState === 'limited' || reachState === 'frozen') {
    sets.push('reach_state = ?');
    params.push(reachState);
  }
  if (!sets.length) return { ok: false };
  sets.push('updated_at = ?');
  params.push(now());
  params.push(postId);
  await q(`UPDATE posts SET ${sets.join(', ')} WHERE id = ?`, params);
  return { ok: true };
}

async function listTrendingDropsAdmin({ limit = 40 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 40, 100));
  const since = Date.now() - 48 * 60 * 60 * 1000;
  const rows = await many(
    `SELECT p.id, p.text, p.author_user_id, p.created_at, p.view_count,
            u.display_name AS author_display_name,
            COALESCE(l.c, 0)::bigint AS likes,
            COALESCE(r.c, 0)::bigint AS replies,
            COALESCE(s.c, 0)::bigint AS saves,
            COALESCE(t.action, '') AS trending_override
     FROM posts p
     JOIN users u ON u.id = p.author_user_id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS c FROM likes GROUP BY post_id) l ON l.post_id = p.id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS c FROM replies GROUP BY post_id) r ON r.post_id = p.id
     LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS c FROM saved_posts GROUP BY post_id) s ON s.post_id = p.id
     LEFT JOIN trending_overrides t ON t.post_id = p.id
     WHERE p.created_at > ? AND p.moderation_state <> 'blocked' AND p.reach_state <> 'frozen'
     ORDER BY (COALESCE(l.c,0)*1.2 + COALESCE(r.c,0)*1.5 + COALESCE(s.c,0)*1.3 + p.view_count * 0.04) DESC
     LIMIT ?`,
    [since, cap]
  );
  return rows;
}

async function setTrendingOverride({ postId, action, actorUserId }) {
  const a = action === 'featured' || action === 'blocked' ? action : null;
  if (!a) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await q(
    `INSERT INTO trending_overrides (post_id, action, updated_by, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (post_id) DO UPDATE SET
       action = EXCLUDED.action, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at`,
    [postId, a, actorUserId || null, now()]
  );
  return { ok: true };
}

async function clearTrendingOverride({ postId }) {
  await q(`DELETE FROM trending_overrides WHERE post_id = ?`, [postId]);
  return { ok: true };
}

async function addUserWarning({ actorUserId, userId, message }) {
  const id = crypto.randomUUID();
  await q(
    `INSERT INTO user_warnings (id, user_id, actor_user_id, message, created_at) VALUES (?, ?, ?, ?, ?)`,
    [id, userId, actorUserId || null, String(message || '').trim().slice(0, 2000), now()]
  );
  return { warningId: id };
}

async function setUserPostingMute({ userId, mutedUntilMs }) {
  await q(`UPDATE users SET posting_muted_until = ? WHERE id = ?`, [Number(mutedUntilMs) || 0, userId]);
  return { ok: true };
}

async function setCreatorVerifiedFlag({ userId, verified }) {
  await q(`UPDATE users SET creator_verified = ? WHERE id = ?`, [verified ? 1 : 0, userId]);
  return { ok: true };
}

async function getUserDropsStats(userId) {
  const [posts, warns, reps] = await Promise.all([
    one(`SELECT COUNT(*)::int AS c FROM posts WHERE author_user_id = ?`, [userId]),
    one(`SELECT COUNT(*)::int AS c FROM user_warnings WHERE user_id = ?`, [userId]),
    one(
      `SELECT COUNT(*)::int AS c FROM moderation_reports WHERE target_type = 'user' AND target_id = ?`,
      [userId]
    ),
  ]);
  return {
    postCount: Number(posts?.c || 0),
    warningCount: Number(warns?.c || 0),
    reportsAsTarget: Number(reps?.c || 0),
  };
}

async function getUserStorageUsageStats(userId) {
  const [msg, feed, posts] = await Promise.all([
    one(
      `SELECT
         COUNT(*)::int AS file_count,
         COALESCE(SUM(
           COALESCE(octet_length(TRIM(media_url)), 0) +
           COALESCE(octet_length(TRIM(thumbnail_url)), 0)
         ), 0)::bigint AS approx_bytes
       FROM messages
       WHERE sender_id = ?
         AND deleted_at IS NULL
         AND (
           (media_url IS NOT NULL AND TRIM(media_url) <> '') OR
           (thumbnail_url IS NOT NULL AND TRIM(thumbnail_url) <> '')
         )`,
      [userId]
    ),
    one(
      `SELECT
         COUNT(*)::int AS file_count,
         COALESCE(SUM(COALESCE(octet_length(TRIM(media_url)), 0)), 0)::bigint AS approx_bytes
       FROM feed_posts
       WHERE author_user_id = ?
         AND media_url IS NOT NULL
         AND TRIM(media_url) <> ''`,
      [userId]
    ),
    one(
      `SELECT
         COUNT(*)::int AS file_count,
         COALESCE(SUM(
           COALESCE(octet_length(TRIM(image_url)), 0) +
           COALESCE(octet_length(TRIM(video_url)), 0)
         ), 0)::bigint AS approx_bytes
       FROM posts
       WHERE author_user_id = ?
         AND (
           (image_url IS NOT NULL AND TRIM(image_url) <> '') OR
           (video_url IS NOT NULL AND TRIM(video_url) <> '')
         )`,
      [userId]
    ),
  ]);

  const messageFiles = Number(msg?.file_count || 0);
  const feedFiles = Number(feed?.file_count || 0);
  const postFiles = Number(posts?.file_count || 0);
  const totalFiles = messageFiles + feedFiles + postFiles;
  const approxBytes =
    Number(msg?.approx_bytes || 0) +
    Number(feed?.approx_bytes || 0) +
    Number(posts?.approx_bytes || 0);

  return {
    totalFiles,
    approxStoredBytes: approxBytes,
    buckets: {
      messages: { files: messageFiles, approxBytes: Number(msg?.approx_bytes || 0) },
      feedPosts: { files: feedFiles, approxBytes: Number(feed?.approx_bytes || 0) },
      posts: { files: postFiles, approxBytes: Number(posts?.approx_bytes || 0) },
    },
  };
}

async function getDropsEngagementAnalytics() {
  const day = Date.now() - 24 * 60 * 60 * 1000;
  const [likes, replies, saves, posts] = await Promise.all([
    one(`SELECT COUNT(*)::int AS c FROM likes WHERE created_at > ?`, [day]),
    one(`SELECT COUNT(*)::int AS c FROM replies WHERE created_at > ?`, [day]),
    one(`SELECT COUNT(*)::int AS c FROM saved_posts WHERE saved_at > ?`, [day]),
    one(`SELECT COUNT(*)::int AS c FROM posts WHERE created_at > ?`, [day]),
  ]);
  return {
    window: '24h',
    likes: Number(likes?.c || 0),
    replies: Number(replies?.c || 0),
    saves: Number(saves?.c || 0),
    posts: Number(posts?.c || 0),
  };
}

function parseAnalyticsRange(rangeRaw) {
  const key = String(rangeRaw || '7d').trim().toLowerCase();
  if (key === '24h') return { key, windowMs: 24 * 60 * 60 * 1000, bucketMs: 60 * 60 * 1000 };
  if (key === '30d') return { key, windowMs: 30 * 24 * 60 * 60 * 1000, bucketMs: 24 * 60 * 60 * 1000 };
  if (key === '90d') return { key, windowMs: 90 * 24 * 60 * 60 * 1000, bucketMs: 7 * 24 * 60 * 60 * 1000 };
  return { key: '7d', windowMs: 7 * 24 * 60 * 60 * 1000, bucketMs: 24 * 60 * 60 * 1000 };
}

function buildBuckets(startMs, endMs, bucketMs) {
  const out = [];
  for (let t = startMs; t < endMs; t += bucketMs) {
    out.push({ at: t, label: new Date(t).toISOString() });
  }
  return out;
}

function mapSeries(rows, buckets) {
  const byBucket = new Map();
  for (const row of rows || []) {
    const k = Math.round(Number(row.bucket_start_ms || 0));
    byBucket.set(k, Number(row.c || 0));
  }
  return buckets.map((bucket) => {
    const at = Math.round(Number(bucket.at || 0));
    return {
      at,
      label: bucket.label,
      value: byBucket.get(at) ?? byBucket.get(Math.round(at)) ?? 0,
    };
  });
}

function calcSpeed(current, previous) {
  if (previous <= 0) {
    return current > 0 ? 100 : 0;
  }
  return Number((((current - previous) / previous) * 100).toFixed(2));
}

async function getLiveStatusAnalytics({ range = '7d' } = {}) {
  const parsed = parseAnalyticsRange(range);
  const endMs = Date.now();
  const startMs = endMs - parsed.windowMs;
  const previousStartMs = startMs - parsed.windowMs;
  const buckets = buildBuckets(startMs, endMs, parsed.bucketMs);
  const dropRowsPromise = many(
    `SELECT ((created_at - ?) / ?) * ? + ? AS bucket_start_ms, COUNT(*)::int AS c
     FROM posts
     WHERE created_at >= ? AND created_at < ?
     GROUP BY bucket_start_ms
     ORDER BY bucket_start_ms ASC`,
    [startMs, parsed.bucketMs, parsed.bucketMs, startMs, startMs, endMs]
  );
  const exploreRowsPromise = many(
    `SELECT ((created_at - ?) / ?) * ? + ? AS bucket_start_ms, COUNT(*)::int AS c
     FROM analytics_events
     WHERE created_at >= ? AND created_at < ?
       AND (
         LOWER(event_name) LIKE 'explore%'
         OR LOWER(event_name) LIKE 'discover%'
         OR LOWER(event_name) LIKE '%_discover%'
       )
     GROUP BY bucket_start_ms
     ORDER BY bucket_start_ms ASC`,
    [startMs, parsed.bucketMs, parsed.bucketMs, startMs, startMs, endMs]
  );
  const chatRowsPromise = many(
    `SELECT ((created_at - ?) / ?) * ? + ? AS bucket_start_ms, COUNT(*)::int AS c
     FROM messages
     WHERE created_at >= ? AND created_at < ? AND deleted_at IS NULL
     GROUP BY bucket_start_ms
     ORDER BY bucket_start_ms ASC`,
    [startMs, parsed.bucketMs, parsed.bucketMs, startMs, startMs, endMs]
  );
  const voiceRowsPromise = many(
    `SELECT ((started_at - ?) / ?) * ? + ? AS bucket_start_ms, COUNT(*)::int AS c
     FROM voice_rooms
     WHERE started_at >= ? AND started_at < ?
     GROUP BY bucket_start_ms
     ORDER BY bucket_start_ms ASC`,
    [startMs, parsed.bucketMs, parsed.bucketMs, startMs, startMs, endMs]
  );
  const totalsPromise = Promise.all([
    one(`SELECT COUNT(*)::int AS c FROM posts WHERE created_at >= ? AND created_at < ?`, [startMs, endMs]),
    one(
      `SELECT COUNT(*)::int AS c FROM analytics_events
       WHERE created_at >= ? AND created_at < ?
         AND (
           LOWER(event_name) LIKE 'explore%'
           OR LOWER(event_name) LIKE 'discover%'
           OR LOWER(event_name) LIKE '%_discover%'
         )`,
      [startMs, endMs]
    ),
    one(`SELECT COUNT(*)::int AS c FROM messages WHERE created_at >= ? AND created_at < ? AND deleted_at IS NULL`, [
      startMs,
      endMs,
    ]),
    one(`SELECT COUNT(*)::int AS c FROM voice_rooms WHERE started_at >= ? AND started_at < ?`, [startMs, endMs]),
  ]);
  const previousTotalsPromise = Promise.all([
    one(`SELECT COUNT(*)::int AS c FROM posts WHERE created_at >= ? AND created_at < ?`, [previousStartMs, startMs]),
    one(
      `SELECT COUNT(*)::int AS c FROM analytics_events
       WHERE created_at >= ? AND created_at < ?
         AND (
           LOWER(event_name) LIKE 'explore%'
           OR LOWER(event_name) LIKE 'discover%'
           OR LOWER(event_name) LIKE '%_discover%'
         )`,
      [previousStartMs, startMs]
    ),
    one(
      `SELECT COUNT(*)::int AS c FROM messages WHERE created_at >= ? AND created_at < ? AND deleted_at IS NULL`,
      [previousStartMs, startMs]
    ),
    one(`SELECT COUNT(*)::int AS c FROM voice_rooms WHERE started_at >= ? AND started_at < ?`, [previousStartMs, startMs]),
  ]);
  const [dropRows, exploreRows, chatRows, voiceRows, totals, previousTotals] = await Promise.all([
    dropRowsPromise,
    exploreRowsPromise,
    chatRowsPromise,
    voiceRowsPromise,
    totalsPromise,
    previousTotalsPromise,
  ]);
  const dropsTotal = Number(totals[0]?.c || 0);
  const exploreTotal = Number(totals[1]?.c || 0);
  const chatsTotal = Number(totals[2]?.c || 0);
  const voiceRoomsTotal = Number(totals[3]?.c || 0);
  const previousDropsTotal = Number(previousTotals[0]?.c || 0);
  const previousExploreTotal = Number(previousTotals[1]?.c || 0);
  const previousChatsTotal = Number(previousTotals[2]?.c || 0);
  const previousVoiceRoomsTotal = Number(previousTotals[3]?.c || 0);
  return {
    range: parsed.key,
    bucketMs: parsed.bucketMs,
    windowMs: parsed.windowMs,
    startMs,
    endMs,
    modules: {
      drops: {
        total: dropsTotal,
        previousTotal: previousDropsTotal,
        speedPct: calcSpeed(dropsTotal, previousDropsTotal),
        series: mapSeries(dropRows, buckets),
      },
      explore: {
        total: exploreTotal,
        previousTotal: previousExploreTotal,
        speedPct: calcSpeed(exploreTotal, previousExploreTotal),
        series: mapSeries(exploreRows, buckets),
      },
      chats: {
        total: chatsTotal,
        previousTotal: previousChatsTotal,
        speedPct: calcSpeed(chatsTotal, previousChatsTotal),
        series: mapSeries(chatRows, buckets),
      },
      voiceRooms: {
        total: voiceRoomsTotal,
        previousTotal: previousVoiceRoomsTotal,
        speedPct: calcSpeed(voiceRoomsTotal, previousVoiceRoomsTotal),
        series: mapSeries(voiceRows, buckets),
      },
    },
    live: {
      activeVoiceRoomsNow: Number((await one(`SELECT COUNT(*)::int AS c FROM voice_rooms WHERE ended_at IS NULL`))?.c || 0),
    },
  };
}

async function listTopDropCreators({ limit = 15 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 15, 50));
  return many(
    `SELECT p.author_user_id AS user_id, u.display_name, COUNT(*)::int AS post_count
     FROM posts p
     JOIN users u ON u.id = p.author_user_id
     WHERE p.created_at > ?
     GROUP BY p.author_user_id, u.display_name
     ORDER BY post_count DESC
     LIMIT ?`,
    [Date.now() - 7 * 24 * 60 * 60 * 1000, cap]
  );
}

async function listDropsAiReviewQueue({ limit = 50 }) {
  const cap = Math.max(1, Math.min(Number(limit) || 50, 100));
  return many(
    `SELECT q.id, q.post_id, q.kind, q.score, q.payload_json, q.status, q.created_at,
            p.text AS post_preview, u.display_name AS author_name
     FROM drops_ai_review_queue q
     JOIN posts p ON p.id = q.post_id
     JOIN users u ON u.id = p.author_user_id
     WHERE q.status = 'pending'
     ORDER BY q.score DESC, q.created_at ASC
     LIMIT ?`,
    [cap]
  );
}

async function resolveDropsAiReviewItem({ id, status }) {
  const s = status === 'dismissed' || status === 'confirmed' ? status : 'dismissed';
  await q(`UPDATE drops_ai_review_queue SET status = ? WHERE id = ?`, [s, id]);
  return { ok: true };
}

function isReleaseNotesCategory(category) {
  const c = String(category || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!c) return false;
  if (c === 'rn' || c === 'release' || c === 'release notes' || c === 'release-notes' || c === 'release note') {
    return true;
  }
  if (c.includes('release note')) return true;
  return false;
}

function normalizeBlogStatus(raw) {
  const s = String(raw || 'published').trim().toLowerCase();
  return s === 'draft' ? 'draft' : 'published';
}

const CMS_BLOG_POST_SELECT = `slug, title, published_at, updated_at, category, excerpt, featured, dek, body_json, body_html, cover_image_url, app_whats_new, status`;

async function getCmsBundle() {
  const [blogRows, installmentRows, helpRows] = await Promise.all([
    many(
      `SELECT ${CMS_BLOG_POST_SELECT}
       FROM cms_blog_posts
       WHERE COALESCE(status, 'published') = 'published'
       ORDER BY published_at DESC`
    ),
    many(`SELECT id, title, description, months FROM cms_installments ORDER BY months ASC`),
    many(`SELECT id, title, answer FROM cms_help_articles ORDER BY id ASC`),
  ]);

  return {
    blogPosts: blogRows.map((r) => ({
      slug: r.slug,
      title: r.title,
      publishedAt: Number(r.published_at || 0),
      updatedAt: r.updated_at != null ? Number(r.updated_at) : null,
      category: r.category,
      excerpt: r.excerpt,
      featured: Number(r.featured || 0) === 1,
      dek: r.dek || null,
      body: parseJson(r.body_json, []),
      bodyHtml: String(r.body_html || ''),
      coverImageUrl: r.cover_image_url || null,
    })),
    installments: installmentRows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      months: Number(r.months || 0),
    })),
    helpArticles: helpRows.map((r) => ({ id: r.id, title: r.title, answer: r.answer })),
  };
}

async function replaceCmsBundle(payload) {
  const state = payload && typeof payload === 'object' ? payload : {};
  const blogPosts = Array.isArray(state.blogPosts) ? state.blogPosts : [];
  const installments = Array.isArray(state.installments) ? state.installments : [];
  const helpArticles = Array.isArray(state.helpArticles) ? state.helpArticles : [];

  await q('BEGIN');
  try {
    await q('DELETE FROM cms_blog_posts');
    await q('DELETE FROM cms_installments');
    await q('DELETE FROM cms_help_articles');

    for (const p of blogPosts) {
      const safeHtml = sanitizeBlogHtml(p.bodyHtml || '');
      const coverImageUrl = p.coverImageUrl ? String(p.coverImageUrl).trim() : null;
      await q(
        `INSERT INTO cms_blog_posts (slug, title, published_at, updated_at, category, excerpt, featured, dek, body_json, body_html, cover_image_url, app_whats_new, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(p.slug || '').trim(),
          String(p.title || '').trim(),
          Number(p.publishedAt || now()),
          p.updatedAt != null ? Number(p.updatedAt) : null,
          String(p.category || 'company'),
          String(p.excerpt || htmlToExcerpt(safeHtml)).trim(),
          p.featured ? 1 : 0,
          p.dek ? String(p.dek) : null,
          JSON.stringify(Array.isArray(p.body) ? p.body : []),
          safeHtml,
          coverImageUrl,
          p.appWhatsNew ? 1 : 0,
          normalizeBlogStatus(p.status),
        ]
      );
    }

    for (const i of installments) {
      await q(
        `INSERT INTO cms_installments (id, title, description, months) VALUES (?, ?, ?, ?)`,
        [String(i.id || crypto.randomUUID()), String(i.title || ''), String(i.description || ''), Number(i.months || 1)]
      );
    }

    for (const h of helpArticles) {
      await q(`INSERT INTO cms_help_articles (id, title, answer) VALUES (?, ?, ?)`, [
        String(h.id || crypto.randomUUID()),
        String(h.title || ''),
        String(h.answer || ''),
      ]);
    }

    await q('COMMIT');
  } catch (e) {
    await q('ROLLBACK');
    throw e;
  }
}

async function listCmsBlogPostsAdmin({ search = '', status = '', limit = 100 } = {}) {
  const cap = Math.max(1, Math.min(Number(limit) || 100, 250));
  const qSearch = String(search || '').trim().toLowerCase();
  const statusFilter = normalizeBlogStatus(status) === 'draft' && status ? 'draft' : status === 'published' ? 'published' : '';
  const clauses = [];
  const params = [];
  if (qSearch) {
    clauses.push(`(LOWER(title) LIKE ? OR LOWER(slug) LIKE ? OR LOWER(category) LIKE ?)`);
    params.push(`%${qSearch}%`, `%${qSearch}%`, `%${qSearch}%`);
  }
  if (statusFilter) {
    clauses.push(`COALESCE(status, 'published') = ?`);
    params.push(statusFilter);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return many(
    `SELECT ${CMS_BLOG_POST_SELECT}
     FROM cms_blog_posts
     ${where}
     ORDER BY COALESCE(updated_at, published_at) DESC
     LIMIT ?`,
    [...params, cap]
  );
}

async function createCmsBlogPostAdmin(payload) {
  const nowTs = Date.now();
  const title = String(payload?.title || '').trim();
  if (!title) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const slugBase = String(payload?.slug || title)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  const slug = slugBase || crypto.randomUUID().slice(0, 12);
  const bodyHtml = sanitizeBlogHtml(payload?.bodyHtml || '');
  const excerpt = String(payload?.excerpt || '').trim() || htmlToExcerpt(bodyHtml);
  const coverImageUrl = payload?.coverImageUrl ? String(payload.coverImageUrl).trim() : null;
  const status = normalizeBlogStatus(payload?.status);
  const publishNow = payload?.publish === true || status === 'published';
  const publishedAt = publishNow ? nowTs : 0;

  await q(
    `INSERT INTO cms_blog_posts (slug, title, published_at, updated_at, category, excerpt, featured, dek, body_json, body_html, cover_image_url, app_whats_new, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slug,
      title,
      publishedAt,
      null,
      String(payload?.category || 'company').trim() || 'company',
      excerpt,
      payload?.featured ? 1 : 0,
      payload?.dek ? String(payload.dek) : null,
      JSON.stringify(Array.isArray(payload?.body) ? payload.body : []),
      bodyHtml,
      coverImageUrl,
      payload?.appWhatsNew ? 1 : 0,
      publishNow ? 'published' : 'draft',
    ]
  );
  return one(
    `SELECT ${CMS_BLOG_POST_SELECT}
     FROM cms_blog_posts
     WHERE slug = ?
     LIMIT 1`,
    [slug]
  );
}

async function updateCmsBlogPostAdmin(slug, payload) {
  const row = await one(`SELECT * FROM cms_blog_posts WHERE slug = ? LIMIT 1`, [slug]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const nextSlug = payload?.slug
    ? String(payload.slug).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 72) || slug
    : slug;
  const bodyHtml = payload?.bodyHtml !== undefined ? sanitizeBlogHtml(payload.bodyHtml) : String(row.body_html || '');
  const excerpt =
    payload?.excerpt !== undefined
      ? String(payload.excerpt || '').trim() || htmlToExcerpt(bodyHtml)
      : String(row.excerpt || '').trim() || htmlToExcerpt(bodyHtml);
  const coverImageUrl =
    payload?.coverImageUrl !== undefined
      ? (payload.coverImageUrl ? String(payload.coverImageUrl).trim() : null)
      : row.cover_image_url || null;

  const nextAppWhatsNew =
    payload?.appWhatsNew !== undefined ? (payload.appWhatsNew ? 1 : 0) : Number(row.app_whats_new || 0);

  let nextStatus =
    payload?.status !== undefined
      ? normalizeBlogStatus(payload.status)
      : normalizeBlogStatus(row.status);
  if (payload?.publish === true) nextStatus = 'published';

  let nextPublishedAt = Number(row.published_at || 0);
  if (nextStatus === 'published' && nextPublishedAt <= 0) {
    nextPublishedAt = Date.now();
  }
  if (nextStatus === 'draft') {
    nextPublishedAt = 0;
  }

  await q(
    `UPDATE cms_blog_posts
     SET slug = ?, title = ?, published_at = ?, updated_at = ?, category = ?, excerpt = ?, featured = ?, dek = ?, body_html = ?, cover_image_url = ?, app_whats_new = ?, status = ?
     WHERE slug = ?`,
    [
      nextSlug,
      payload?.title !== undefined ? String(payload.title || '').trim() : String(row.title || ''),
      nextPublishedAt,
      Date.now(),
      payload?.category !== undefined ? String(payload.category || 'company').trim() || 'company' : String(row.category || 'company'),
      excerpt,
      payload?.featured !== undefined ? (payload.featured ? 1 : 0) : Number(row.featured || 0),
      payload?.dek !== undefined ? (payload.dek ? String(payload.dek) : null) : row.dek || null,
      bodyHtml,
      coverImageUrl,
      nextAppWhatsNew,
      nextStatus,
      slug,
    ]
  );
  return one(
    `SELECT ${CMS_BLOG_POST_SELECT}
     FROM cms_blog_posts
     WHERE slug = ?
     LIMIT 1`,
    [nextSlug]
  );
}

async function deleteCmsBlogPostAdmin(slug) {
  const before = await one(`SELECT slug FROM cms_blog_posts WHERE slug = ? LIMIT 1`, [slug]);
  if (!before) return { deleted: false };
  await q(`DELETE FROM cms_blog_posts WHERE slug = ?`, [slug]);
  return { deleted: true };
}

/** Public in-app “What’s new”: super-admin–pinned posts plus release-notes categories (see `isReleaseNotesCategory`). */
async function listPublicWhatsNewPosts({ limit = 40 } = {}) {
  const cap = Math.max(1, Math.min(Number(limit) || 40, 80));
  const rows = await many(
    `SELECT slug, title, excerpt, published_at, category, app_whats_new
     FROM cms_blog_posts
     WHERE COALESCE(status, 'published') = 'published'
     ORDER BY published_at DESC
     LIMIT 250`
  );
  const out = [];
  for (const r of rows) {
    const pinned = Number(r.app_whats_new || 0) === 1;
    const rn = isReleaseNotesCategory(r.category);
    if (!pinned && !rn) continue;
    const badge = pinned ? 'app_update' : 'release_notes';
    out.push({
      slug: r.slug,
      title: String(r.title || '').trim(),
      excerpt: String(r.excerpt || '').trim(),
      publishedAt: Number(r.published_at || 0),
      category: String(r.category || ''),
      badge,
    });
    if (out.length >= cap) break;
  }
  return out;
}


module.exports = {
  canAccessByAllowlist,
  getUserAuthContext,
  isAdminDevMode,
  isAdminUser,
  isSuperAdminUser,
  userSegmentWhere,
  listUsers,
  createAdminUser,
  listCirclesAdmin,
  createCircleAdmin,
  createCircleAsCreator,
  isCircleSlugAvailable,
  publishPublicCircleFromStudio,
  listUserAdminCircles,
  updateCircleAdmin,
  updateAssignedCircleAsCreator,
  deleteCircleAdmin,
  listCreatorAssignedCircles,
  listCircleAdminsAdmin,
  listCircleAdminCandidatesAdmin,
  bindCircleAdmin,
  unbindCircleAdmin,
  grantRole,
  revokeRole,
  forceLogoutUser,
  setAccountStatus,
  updateUserProfile,
  deleteUserAccount,
  listModerationReports,
  updateModerationReport,
  getConfig,
  setConfig,
  getDashboardCounts,
  getFunnelMetrics,
  listAuditLogs,
  listDropsModerationQueue,
  adminUpdateDrop,
  listTrendingDropsAdmin,
  setTrendingOverride,
  clearTrendingOverride,
  addUserWarning,
  setUserPostingMute,
  setCreatorVerifiedFlag,
  getUserDropsStats,
  getUserStorageUsageStats,
  getLiveStatusAnalytics,
  getDropsEngagementAnalytics,
  listTopDropCreators,
  listDropsAiReviewQueue,
  resolveDropsAiReviewItem,
  listMediaArtifacts,
  listMediaMetadata,
  deleteMediaArtifact,
  getSystemHealthSummary,
  getCmsBundle,
  replaceCmsBundle,
  listCmsBlogPostsAdmin,
  createCmsBlogPostAdmin,
  updateCmsBlogPostAdmin,
  deleteCmsBlogPostAdmin,
  listPublicWhatsNewPosts,
  listSupportQueueAdmin,
  getUsersInsights,
  flagUserAdmin,
  clearUserFlagsAdmin,
};
