/**
 * Per-component submission storage (sandbox).
 */
const { q, one, many } = require('../db');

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

async function ensureComponentSubmissionTables() {
  await q(`
    CREATE TABLE IF NOT EXISTS studio_component_submissions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT,
      user_id TEXT NOT NULL,
      component_id TEXT NOT NULL,
      section TEXT NOT NULL,
      title TEXT NOT NULL,
      change_summary TEXT,
      ai_summary TEXT,
      preview_snapshot_json TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      original_json TEXT NOT NULL,
      modified_json TEXT NOT NULL,
      diff_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  const cols = await many('PRAGMA table_info(studio_component_submissions)');
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('ai_summary')) {
    await q('ALTER TABLE studio_component_submissions ADD COLUMN ai_summary TEXT');
  }
  if (!names.has('preview_snapshot_json')) {
    await q('ALTER TABLE studio_component_submissions ADD COLUMN preview_snapshot_json TEXT');
  }
}

function mapRow(row) {
  if (!row) return null;
  const out = { ...row };
  out.originalComponent = parseJson(out.original_json);
  out.modifiedComponent = parseJson(out.modified_json);
  out.diff = parseJson(out.diff_json);
  out.previewSnapshot = parseJson(out.preview_snapshot_json);
  delete out.original_json;
  delete out.modified_json;
  delete out.diff_json;
  delete out.preview_snapshot_json;
  return out;
}

async function createComponentSubmission(userId, payload) {
  await ensureComponentSubmissionTables();
  const {
    workspaceId,
    componentId,
    section,
    originalComponent,
    modifiedComponent,
    changeSummary,
    diff,
    title,
  } = payload;
  if (!componentId || !section || !originalComponent || !modifiedComponent) {
    const err = new Error('invalid_component_submission');
    err.code = 'invalid_component_submission';
    throw err;
  }
  const id = `csub_${now()}_${Math.random().toString(36).slice(2, 8)}`;
  const t = now();
  const safeTitle = String(title || `${section}/${componentId}`).slice(0, 200);
  await q(
    `INSERT INTO studio_component_submissions
     (id, workspace_id, user_id, component_id, section, title, change_summary, status,
      original_json, modified_json, diff_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)`,
    [
      id,
      workspaceId || null,
      userId,
      componentId,
      section,
      safeTitle,
      String(changeSummary || '').slice(0, 2000),
      JSON.stringify(originalComponent),
      JSON.stringify(modifiedComponent),
      JSON.stringify(diff || {}),
      t,
      t,
    ]
  );
  return mapRow(await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [id]));
}

async function quickSubmitComponentSubmission(userId, payload, { aiSummary } = {}) {
  await ensureComponentSubmissionTables();
  const {
    workspaceId,
    componentId,
    section,
    originalComponent,
    modifiedComponent,
    changeSummary,
    diff,
    title,
    previewSnapshot,
  } = payload;
  if (!componentId || !section || !originalComponent || !modifiedComponent) {
    const err = new Error('invalid_component_submission');
    err.code = 'invalid_component_submission';
    throw err;
  }
  const id = `csub_${now()}_${Math.random().toString(36).slice(2, 8)}`;
  const t = now();
  const safeTitle = String(title || `${section}/${componentId}`).slice(0, 200);
  const summary = String(changeSummary || '').slice(0, 2000);
  const ai = String(aiSummary || summary || diff?.summary || 'Component updated').slice(0, 4000);
  await q(
    `INSERT INTO studio_component_submissions
     (id, workspace_id, user_id, component_id, section, title, change_summary, ai_summary,
      preview_snapshot_json, status, original_json, modified_json, diff_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', ?, ?, ?, ?, ?)`,
    [
      id,
      workspaceId || null,
      userId,
      componentId,
      section,
      safeTitle,
      summary,
      ai,
      JSON.stringify(previewSnapshot || {}),
      JSON.stringify(originalComponent),
      JSON.stringify(modifiedComponent),
      JSON.stringify(diff || {}),
      t,
      t,
    ]
  );
  return mapRow(await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [id]));
}

async function submitComponentSubmission(userId, submissionId) {
  await ensureComponentSubmissionTables();
  const row = await one(
    'SELECT * FROM studio_component_submissions WHERE id = ? AND user_id = ? LIMIT 1',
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
  const t = now();
  await q(
    `UPDATE studio_component_submissions
     SET status = 'submitted', updated_at = ?, review_note = NULL, reviewed_by = NULL, reviewed_at = NULL
     WHERE id = ?`,
    [t, submissionId]
  );
  return mapRow(await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [submissionId]));
}

async function listComponentSubmissionsForUser(userId, limit = 80) {
  await ensureComponentSubmissionTables();
  const rows = await many(
    `SELECT id, component_id, section, title, change_summary, ai_summary, status, created_at, updated_at, reviewed_at, review_note
     FROM studio_component_submissions
     WHERE user_id = ?
     ORDER BY updated_at DESC
     LIMIT ?`,
    [userId, limit]
  );
  return rows;
}

async function listComponentSubmissionsForReview({ status = 'submitted', limit = 100 } = {}) {
  await ensureComponentSubmissionTables();
  const safeStatus = ['submitted', 'approved', 'rejected', 'draft', ''].includes(status) ? status : 'submitted';
  const params = [];
  let where = '1=1';
  if (safeStatus) {
    where = 's.status = ?';
    params.push(safeStatus);
  }
  params.push(limit);
  return many(
    `SELECT s.id, s.component_id, s.section, s.title, s.change_summary, s.status,
            s.created_at, s.updated_at, s.reviewed_at, s.review_note, s.user_id,
            u.display_name AS contributor_name
     FROM studio_component_submissions s
     LEFT JOIN users u ON u.id = s.user_id
     WHERE ${where}
     ORDER BY CASE s.status WHEN 'submitted' THEN 0 ELSE 1 END, s.updated_at DESC
     LIMIT ?`,
    params
  );
}

async function getComponentSubmissionForReview(submissionId) {
  await ensureComponentSubmissionTables();
  return mapRow(await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [submissionId]));
}

async function reviewComponentSubmission({ submissionId, actorUserId, status, reviewNote }) {
  await ensureComponentSubmissionTables();
  const safeStatus = status === 'approved' || status === 'rejected' ? status : null;
  if (!safeStatus) {
    const err = new Error('invalid_status');
    err.code = 'invalid_status';
    throw err;
  }
  const row = await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [submissionId]);
  if (!row) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  if (row.status !== 'submitted') {
    const err = new Error('not_pending');
    err.code = 'not_pending';
    throw err;
  }
  const t = now();
  await q(
    `UPDATE studio_component_submissions
     SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`,
    [safeStatus, String(reviewNote || '').slice(0, 2000), actorUserId, t, t, submissionId]
  );
  return { submission: mapRow(await one('SELECT * FROM studio_component_submissions WHERE id = ? LIMIT 1', [submissionId])) };
}

module.exports = {
  ensureComponentSubmissionTables,
  createComponentSubmission,
  quickSubmitComponentSubmission,
  submitComponentSubmission,
  listComponentSubmissionsForUser,
  listComponentSubmissionsForReview,
  getComponentSubmissionForReview,
  reviewComponentSubmission,
};
