const fs = require('fs');
const path = require('path');
const { q, one, many } = require('../db');
const adminService = require('../adminService');
const { applySandboxSeedsAsync } = require('./sandboxSeeds');
const { compileChangesetHooks } = require('./hookCompiler');
const { enqueueMerge } = require('./mergeService');

const BUNDLE_ROOT = path.resolve(__dirname, '../../Studio/devkit/bundle');
const MANIFEST_PATH = path.resolve(__dirname, '../../Studio/devkit/manifest.json');
const POLICY_PATH = path.resolve(__dirname, '../../Studio/devkit/policy.json');

function loadDevkitManifest() {
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    return { version: '0.1.0', builtAt: 0, changelog: '', fileHashes: {} };
  }
}

function getDevkitVersion() {
  return loadDevkitManifest().version || '0.1.0';
}

const SECRET_PATTERNS = [
  /DATABASE_URL/i,
  /JWT_SECRET/i,
  /password_hash/i,
  /sk-[a-z0-9]{20,}/i,
  /api[_-]?key/i,
  /secret[_-]?key/i,
  /BEGIN (RSA |EC )?PRIVATE KEY/,
];

function now() {
  return Date.now();
}

function parseJson(raw, fallback = null) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function loadPolicy() {
  try {
    return JSON.parse(fs.readFileSync(POLICY_PATH, 'utf8'));
  } catch {
    return {
      editablePaths: ['workspace/ui/**', 'workspace/hooks/**', 'workspace/assets/**', 'workspace/circle/**'],
      forbiddenPaths: ['**/.env', '**/server/**'],
    };
  }
}

function globMatch(pattern, relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const p = pattern.replace(/\\/g, '/');
  if (p.endsWith('/**')) {
    const base = p.slice(0, -3);
    return norm === base || norm.startsWith(`${base}/`);
  }
  if (p.startsWith('**/')) {
    const suffix = p.slice(3);
    return norm === suffix || norm.endsWith(`/${suffix}`) || norm.includes(`/${suffix}`);
  }
  return norm === p;
}

function isPathAllowed(relPath, policy) {
  const normalized = relPath.replace(/^workspace\//, '').replace(/\\/g, '/');
  const forbidden = policy.forbiddenPaths || [];
  if (forbidden.some((pat) => globMatch(pat.replace(/^workspace\//, ''), normalized))) {
    return false;
  }
  const editable = policy.editablePaths || [];
  return editable.some((pat) => globMatch(pat.replace(/^workspace\//, ''), normalized));
}

function walkBundle(dir, base = '') {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    const stat = fs.statSync(full);
    if (stat.isDirectory()) {
      out.push(...walkBundle(full, rel));
    } else {
      out.push({
        path: rel.replace(/\\/g, '/'),
        content: fs.readFileSync(full, 'utf8'),
      });
    }
  }
  return out;
}

async function ensureStudioColumns() {
  const alters = [
    'ALTER TABLE studio_submissions ADD COLUMN changeset_json TEXT',
    'ALTER TABLE studio_submissions ADD COLUMN review_note TEXT',
    'ALTER TABLE studio_submissions ADD COLUMN reviewed_by TEXT',
    'ALTER TABLE studio_submissions ADD COLUMN reviewed_at BIGINT',
  ];
  for (const sql of alters) {
    try {
      await q(sql);
    } catch {
      // column already exists
    }
  }
}

async function ensureStudioTables() {
  await q(`
    CREATE TABLE IF NOT EXISTS studio_contributors (
      user_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Contributor',
      trust_tier TEXT NOT NULL DEFAULT 'fan',
      created_at BIGINT NOT NULL
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS studio_submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      changeset_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS studio_submission_events (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata_json TEXT,
      created_at BIGINT NOT NULL
    )
  `);
  await ensureStudioColumns();
}

async function recordEvent(submissionId, action, metadata = {}) {
  const t = now();
  const evtId = `evt_${submissionId}_${action}_${Math.random().toString(36).slice(2, 6)}`;
  await q(
    `INSERT INTO studio_submission_events (id, submission_id, action, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [evtId, submissionId, action, JSON.stringify(metadata || {}), t]
  );
}

function validateChangeset(changeset) {
  const policy = loadPolicy();
  const errors = [];
  if (!changeset || typeof changeset !== 'object') {
    return { ok: false, errors: ['invalid_changeset'] };
  }
  const files = Array.isArray(changeset.files) ? changeset.files : [];
  if (!files.length) {
    errors.push('empty_changeset');
  }
  for (const file of files) {
    const rel = String(file?.path || '').replace(/\\/g, '/');
    if (!rel) {
      errors.push('missing_path');
      continue;
    }
    if (!isPathAllowed(rel, policy)) {
      errors.push(`forbidden_path:${rel}`);
    }
    const content = String(file?.content || '');
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(content)) {
        errors.push(`secret_pattern:${rel}`);
        break;
      }
    }
    if (content.length > 512_000) {
      errors.push(`file_too_large:${rel}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

async function getDevkitManifest() {
  const manifest = loadDevkitManifest();
  return {
    version: manifest.version || getDevkitVersion(),
    builtAt: manifest.builtAt || 0,
    changelog: manifest.changelog || '',
    fileCount: Object.keys(manifest.fileHashes || {}).length || walkBundle(BUNDLE_ROOT).length,
    fileHashes: manifest.fileHashes || {},
  };
}

async function getDevkitLatest() {
  const manifest = await getDevkitManifest();
  return {
    version: manifest.version,
    phase: 3,
    policyPath: 'Studio/devkit/policy.json',
    downloadNote: 'Signed DevKit bundle — sync via Update files in Circle Studio.',
    fileCount: manifest.fileCount,
    changelog: manifest.changelog,
    builtAt: manifest.builtAt,
  };
}

async function getDevkitBundle(sinceVersion = '') {
  const manifest = loadDevkitManifest();
  const files = walkBundle(BUNDLE_ROOT);
  const currentVersion = manifest.version || getDevkitVersion();
  if (sinceVersion && sinceVersion === currentVersion) {
    return { version: currentVersion, files: [], policy: loadPolicy(), delta: true, unchanged: true };
  }
  return {
    version: currentVersion,
    files,
    policy: loadPolicy(),
    changelog: manifest.changelog || '',
    delta: Boolean(sinceVersion),
  };
}

async function listSubmissionsForUser(userId, limit = 50) {
  await ensureStudioTables();
  return many(
    `SELECT id, title, summary, status, created_at, updated_at, reviewed_at, review_note
     FROM studio_submissions
     WHERE user_id = ?
     ORDER BY updated_at DESC
     LIMIT ?`,
    [userId, limit]
  );
}

async function getSubmissionForUser(userId, submissionId) {
  await ensureStudioTables();
  return one(
    `SELECT id, user_id, title, summary, status, changeset_json, review_note, reviewed_by, reviewed_at, created_at, updated_at
     FROM studio_submissions
     WHERE id = ? AND user_id = ?
     LIMIT 1`,
    [submissionId, userId]
  );
}

async function createSubmissionDraft(userId, { title, summary, changeset }) {
  await ensureStudioTables();
  if (changeset) {
    const check = validateChangeset(changeset);
    if (!check.ok) {
      const err = new Error('invalid_changeset');
      err.code = 'invalid_changeset';
      err.details = check.errors;
      throw err;
    }
  }
  const id = `sub_${now()}_${Math.random().toString(36).slice(2, 8)}`;
  const t = now();
  await q(
    `INSERT INTO studio_submissions (id, user_id, title, summary, status, changeset_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'draft', ?, ?, ?)`,
    [
      id,
      userId,
      String(title || 'Untitled').slice(0, 200),
      String(summary || '').slice(0, 2000),
      changeset ? JSON.stringify(changeset) : null,
      t,
      t,
    ]
  );
  await recordEvent(id, 'created');
  return one('SELECT * FROM studio_submissions WHERE id = ? LIMIT 1', [id]);
}

async function updateSubmissionDraft(userId, submissionId, { title, summary, changeset }) {
  await ensureStudioTables();
  const row = await one(
    'SELECT * FROM studio_submissions WHERE id = ? AND user_id = ? LIMIT 1',
    [submissionId, userId]
  );
  if (!row) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  if (row.status !== 'draft' && row.status !== 'rejected') {
    const err = new Error('not_editable');
    err.code = 'not_editable';
    throw err;
  }
  if (changeset) {
    const check = validateChangeset(changeset);
    if (!check.ok) {
      const err = new Error('invalid_changeset');
      err.code = 'invalid_changeset';
      err.details = check.errors;
      throw err;
    }
  }
  const t = now();
  const nextStatus = row.status === 'rejected' ? 'draft' : row.status;
  await q(
    `UPDATE studio_submissions
     SET title = COALESCE(?, title),
         summary = COALESCE(?, summary),
         changeset_json = COALESCE(?, changeset_json),
         status = ?,
         updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      title != null ? String(title).slice(0, 200) : null,
      summary != null ? String(summary).slice(0, 2000) : null,
      changeset ? JSON.stringify(changeset) : null,
      nextStatus,
      t,
      submissionId,
      userId,
    ]
  );
  await recordEvent(submissionId, 'updated');
  return one('SELECT * FROM studio_submissions WHERE id = ? LIMIT 1', [submissionId]);
}

async function submitForReview(userId, submissionId) {
  await ensureStudioTables();
  const row = await one(
    'SELECT * FROM studio_submissions WHERE id = ? AND user_id = ? LIMIT 1',
    [submissionId, userId]
  );
  if (!row) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  if (row.status !== 'draft' && row.status !== 'rejected') {
    const err = new Error('already_submitted');
    err.code = 'already_submitted';
    throw err;
  }
  const changeset = parseJson(row.changeset_json);
  const check = validateChangeset(changeset);
  if (!check.ok) {
    const err = new Error('invalid_changeset');
    err.code = 'invalid_changeset';
    err.details = check.errors;
    throw err;
  }
  const t = now();
  await q(
    `UPDATE studio_submissions
     SET status = 'pending', updated_at = ?, review_note = NULL, reviewed_by = NULL, reviewed_at = NULL
     WHERE id = ?`,
    [t, submissionId]
  );
  await recordEvent(submissionId, 'submitted', { fileCount: changeset.files?.length || 0 });
  return one('SELECT * FROM studio_submissions WHERE id = ? LIMIT 1', [submissionId]);
}

async function listSubmissionsForReview({ status = 'pending', limit = 100 } = {}) {
  await ensureStudioTables();
  const safeStatus = ['pending', 'approved', 'rejected', 'draft', ''].includes(status) ? status : 'pending';
  const params = [];
  let where = '1=1';
  if (safeStatus) {
    where = 's.status = ?';
    params.push(safeStatus);
  }
  params.push(limit);
  return many(
    `SELECT s.id, s.user_id, s.title, s.summary, s.status, s.created_at, s.updated_at,
            s.reviewed_by, s.reviewed_at, s.review_note,
            u.display_name AS contributor_name, u.email AS contributor_email
     FROM studio_submissions s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE ${where}
     ORDER BY CASE s.status WHEN 'pending' THEN 0 ELSE 1 END, s.updated_at DESC
     LIMIT ?`,
    params
  );
}

async function getSubmissionForReview(submissionId) {
  await ensureStudioTables();
  const row = await one(
    `SELECT s.*, u.display_name AS contributor_name, u.email AS contributor_email
     FROM studio_submissions s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE s.id = ?
     LIMIT 1`,
    [submissionId]
  );
  if (row?.changeset_json) {
    row.changeset = parseJson(row.changeset_json);
  }
  return row;
}

async function creditTeamMember({ userId, submission, actorUserId }) {
  const user = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [userId]);
  const memberId = `studio-${String(userId).slice(0, 48)}`;
  const existing = await adminService.getConfig('web.teamMembers', []);
  const entry = {
    id: memberId,
    name: user?.display_name || 'Circle Contributor',
    role: 'Circle Studio Contributor',
    bio: String(submission?.summary || 'Shipped UI improvements via Circle Studio.').slice(0, 2000),
    focus: String(submission?.title || 'UI/UX').slice(0, 200),
    badge: 'contributor',
    imageSeed: memberId,
  };
  const withoutDup = (Array.isArray(existing) ? existing : []).filter((m) => m?.id !== memberId);
  await adminService.setConfig({
    key: 'web.teamMembers',
    value: [...withoutDup, entry],
    actorUserId,
  });
  return entry;
}

async function reviewSubmission({ submissionId, actorUserId, status, reviewNote }) {
  await ensureStudioTables();
  const safeStatus = status === 'approved' || status === 'rejected' ? status : null;
  if (!safeStatus) {
    const err = new Error('invalid_status');
    err.code = 'invalid_status';
    throw err;
  }
  const row = await one('SELECT * FROM studio_submissions WHERE id = ? LIMIT 1', [submissionId]);
  if (!row) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  if (row.status !== 'pending') {
    const err = new Error('not_pending');
    err.code = 'not_pending';
    throw err;
  }
  const t = now();
  await q(
    `UPDATE studio_submissions
     SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`,
    [safeStatus, String(reviewNote || '').slice(0, 2000), actorUserId, t, t, submissionId]
  );
  await recordEvent(submissionId, safeStatus, { reviewNote: reviewNote || '', by: actorUserId });

  let teamMember = null;
  let compiledHooks = null;
  let mergeJob = null;
  if (safeStatus === 'approved') {
    teamMember = await creditTeamMember({ userId: row.user_id, submission: row, actorUserId });
    await q(
      `INSERT INTO studio_contributors (user_id, display_name, trust_tier, created_at)
       VALUES (?, ?, 'contributor', ?)
       ON CONFLICT (user_id) DO UPDATE SET trust_tier = 'contributor'`,
      [row.user_id, teamMember.name, t]
    );
    const changeset = parseJson(row.changeset_json);
    compiledHooks = compileChangesetHooks(changeset);
    await recordEvent(submissionId, 'hooks_compiled', {
      hookCount: compiledHooks.hookCount,
      errors: compiledHooks.errors,
    });
    mergeJob = await enqueueMerge({
      submissionId,
      changeset,
      compiledHooks,
      teamMember,
    });
    await recordEvent(submissionId, 'merge_queued', { mergeId: mergeJob.id });
  }

  return {
    submission: await one('SELECT * FROM studio_submissions WHERE id = ? LIMIT 1', [submissionId]),
    teamMember,
    compiledHooks,
    mergeJob,
  };
}

async function ensureContributorRow(userId) {
  await ensureStudioTables();
  const user = await one('SELECT id, display_name FROM users WHERE id = ? LIMIT 1', [userId]);
  if (!user) return null;
  const t = now();
  await q(
    `INSERT INTO studio_contributors (user_id, display_name, trust_tier, created_at)
     VALUES (?, ?, 'fan', ?)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId, user.display_name || 'Contributor', t]
  );
  return one('SELECT * FROM studio_contributors WHERE user_id = ? LIMIT 1', [userId]);
}

async function countForUser(table, userId, extraWhere = '') {
  try {
    const row = await one(
      `SELECT COUNT(*) AS c FROM ${table} WHERE user_id = ? ${extraWhere}`.trim(),
      [userId]
    );
    return Number(row?.c || 0);
  } catch {
    return 0;
  }
}

async function getContributorProfile(userId) {
  const user = await one(
    `SELECT id, display_name, email, circle_id, avatar_url, bio, country, gender,
            is_verified, account_status, profile_completed, creator_verified, created_at
     FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  if (!user) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  const contributor = await ensureContributorRow(userId);
  const [submissions, componentSubmissions, proposals, approvedSubmissions] = await Promise.all([
    countForUser('studio_submissions', userId),
    countForUser('studio_component_submissions', userId),
    countForUser('studio_proposals', userId),
    countForUser('studio_submissions', userId, "AND status = 'approved'"),
  ]);
  return {
    userId: user.id,
    displayName: user.display_name || 'Circle user',
    email: user.email || null,
    circleId: user.circle_id || null,
    avatarUrl: user.avatar_url || null,
    bio: user.bio || null,
    country: user.country || null,
    gender: user.gender || null,
    isVerified: Boolean(Number(user.is_verified)),
    accountStatus: user.account_status || 'active',
    profileCompleted: Boolean(Number(user.profile_completed)),
    creatorVerified: Boolean(Number(user.creator_verified)),
    memberSince: user.created_at,
    contributor: {
      trustTier: contributor?.trust_tier || 'fan',
      joinedAt: contributor?.created_at || user.created_at,
    },
    stats: {
      submissions,
      componentSubmissions,
      proposals,
      approvedSubmissions,
    },
  };
}

async function reseedSandboxData() {
  if (process.env.STUDIO_SANDBOX !== '1') {
    const err = new Error('sandbox_only');
    err.code = 'sandbox_only';
    throw err;
  }
  await q('DELETE FROM studio_proposal_events');
  await q('DELETE FROM studio_proposals');
  await q('DELETE FROM studio_workspaces');
  await q('DELETE FROM studio_submission_events');
  await q('DELETE FROM studio_submissions');
  await q('DELETE FROM studio_contributors');
  await q('DELETE FROM user_roles');
  await q('DELETE FROM circles');
  await q('DELETE FROM users');
  await q('DELETE FROM app_config');
  await applySandboxSeedsAsync(q, now());
  return { ok: true, reseededAt: now() };
}

module.exports = {
  ensureStudioTables,
  getDevkitLatest,
  getDevkitManifest,
  getDevkitBundle,
  getDevkitVersion,
  validateChangeset,
  listSubmissionsForUser,
  getSubmissionForUser,
  createSubmissionDraft,
  updateSubmissionDraft,
  submitForReview,
  listSubmissionsForReview,
  getSubmissionForReview,
  reviewSubmission,
  reseedSandboxData,
  getContributorProfile,
  ensureContributorRow,
};
