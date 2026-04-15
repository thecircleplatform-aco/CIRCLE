const { one, many, q } = require('./db');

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
  const allow = parseAllowlist(process.env.ADMIN_EMAIL_ALLOWLIST);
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

async function listUsers({ search = '', limit = 50 }) {
  const safeSearch = String(search || '').trim().toLowerCase();
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100));
  const rows = await many(
    `SELECT id, display_name, email, circle_id, account_status, created_at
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
    roles: roleMap.get(row.id) || [],
  }));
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

async function forceLogoutUser(userId) {
  await q('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
}

async function setAccountStatus(userId, status) {
  const safe = status === 'suspended' ? 'suspended' : 'active';
  await q('UPDATE users SET account_status = ? WHERE id = ?', [safe, userId]);
}

async function listModerationReports({ status = 'pending', limit = 50 }) {
  const safeStatus = String(status || '').trim();
  const capped = Math.max(1, Math.min(Number(limit) || 50, 100));
  return many(
    `SELECT id, reporter_user_id, target_type, target_id, reason, details, status, created_at
     FROM moderation_reports
     WHERE (? = '' OR status = ?)
     ORDER BY created_at DESC
     LIMIT ?`,
    [safeStatus, safeStatus, capped]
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
  const [users, reports, events, drops] = await Promise.all([
    one('SELECT COUNT(*)::int AS c FROM users'),
    one('SELECT COUNT(*)::int AS c FROM moderation_reports WHERE status = ?', ['pending']),
    one('SELECT COUNT(*)::int AS c FROM analytics_events WHERE created_at > ?', [Date.now() - 24 * 60 * 60 * 1000]),
    one('SELECT COUNT(*)::int AS c FROM posts WHERE created_at > ?', [Date.now() - 24 * 60 * 60 * 1000]),
  ]);
  return {
    users: Number(users?.c || 0),
    pendingReports: Number(reports?.c || 0),
    events24h: Number(events?.c || 0),
    drops24h: Number(drops?.c || 0),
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
  listModerationReports,
  updateModerationReport,
  getConfig,
  setConfig,
  getDashboardCounts,
  getFunnelMetrics,
  listAuditLogs,
};
