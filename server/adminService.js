const crypto = require('crypto');
const { one, many, q } = require('./db');
const { getServerEnv } = require('./envConfig');
const r2Presign = require('./r2Presign');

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

async function isAdminUser(userId) {
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
  if (canAccessByAllowlist(ctx.email)) return true;
  return ctx.roles.includes('admin') || ctx.roles.includes('superadmin');
}

async function isSuperAdminUser(userId) {
  const ctx = await getUserAuthContext(userId);
  if (!ctx) return false;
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

async function listUsers({ search = '', limit = 50 }) {
  const safeSearch = String(search || '').trim().toLowerCase();
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100));
  const rows = await many(
    `SELECT id, display_name, email, circle_id, account_status, created_at, avatar_url, mobile_fingerprint
     FROM users
     WHERE (? = '' OR LOWER(display_name) LIKE ? OR LOWER(COALESCE(email, '')) LIKE ? OR LOWER(COALESCE(circle_id, '')) LIKE ?)
     ORDER BY created_at DESC
     LIMIT ?`,
    [safeSearch, `%${safeSearch}%`, `%${safeSearch}%`, `%${safeSearch}%`, capped]
  );
  const roleRows = await many('SELECT user_id, role FROM user_roles');
  const roleMap = new Map();
  for (const row of roleRows) {
    if (!roleMap.has(row.user_id)) roleMap.set(row.user_id, []);
    roleMap.get(row.user_id).push(row.role);
  }
  return rows.map((row) => ({
    userId: row.id,
    displayName: row.display_name || 'Circle user',
    email: row.email || null,
    circleId: row.circle_id || null,
    accountStatus: row.account_status || 'active',
    createdAt: Number(row.created_at || 0),
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
    mobileFingerprint: row.mobile_fingerprint ? String(row.mobile_fingerprint) : null,
    roles: roleMap.get(row.id) || [],
  }));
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

module.exports = {
  canAccessByAllowlist,
  getUserAuthContext,
  isAdminUser,
  isSuperAdminUser,
  listUsers,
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
  getDropsEngagementAnalytics,
  listTopDropCreators,
  listDropsAiReviewQueue,
  resolveDropsAiReviewItem,
  listMediaArtifacts,
  listMediaMetadata,
  deleteMediaArtifact,
  getSystemHealthSummary,
};
