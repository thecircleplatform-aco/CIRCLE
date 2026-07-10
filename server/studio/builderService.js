/**
 * Virtual Circle Builder — workspace and proposal persistence (sandbox only).
 */
const { q, one, many } = require('../db');
const { generateReviewReport } = require('./reviewEngine');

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

async function ensureBuilderTables() {
  await q(`
    CREATE TABLE IF NOT EXISTS studio_workspaces (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS studio_proposals (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      snapshot_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS studio_proposal_events (
      id TEXT PRIMARY KEY,
      proposal_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata_json TEXT,
      created_at BIGINT NOT NULL
    )
  `);
}

async function recordProposalEvent(proposalId, action, metadata = {}) {
  const t = now();
  const evtId = `pevt_${proposalId}_${action}_${Math.random().toString(36).slice(2, 6)}`;
  await q(
    `INSERT INTO studio_proposal_events (id, proposal_id, action, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [evtId, proposalId, action, JSON.stringify(metadata || {}), t]
  );
}

function mapProposal(row) {
  if (!row) return null;
  const out = { ...row };
  if (out.snapshot_json) {
    out.snapshot = parseJson(out.snapshot_json);
    delete out.snapshot_json;
  }
  return out;
}

async function getOrCreateWorkspace(userId, { name } = {}) {
  await ensureBuilderTables();
  let row = await one(
    `SELECT * FROM studio_workspaces WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1`,
    [userId]
  );
  if (row) return row;
  const t = now();
  const id = `ws_${userId.slice(0, 12)}_${Math.random().toString(36).slice(2, 8)}`;
  await q(
    `INSERT INTO studio_workspaces (id, owner_id, name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, userId, String(name || 'My Virtual Circle').slice(0, 120), t, t]
  );
  return one('SELECT * FROM studio_workspaces WHERE id = ? LIMIT 1', [id]);
}

async function updateWorkspace(userId, workspaceId, { name }) {
  await ensureBuilderTables();
  const row = await one(
    'SELECT * FROM studio_workspaces WHERE id = ? AND owner_id = ? LIMIT 1',
    [workspaceId, userId]
  );
  if (!row) {
    const err = new Error('not_found');
    err.code = 'not_found';
    throw err;
  }
  const t = now();
  await q(
    `UPDATE studio_workspaces SET name = COALESCE(?, name), updated_at = ? WHERE id = ?`,
    [name != null ? String(name).slice(0, 120) : null, t, workspaceId]
  );
  return one('SELECT * FROM studio_workspaces WHERE id = ? LIMIT 1', [workspaceId]);
}

async function listProposalsForUser(userId, limit = 50) {
  await ensureBuilderTables();
  const rows = await many(
    `SELECT id, workspace_id, title, summary, status, created_at, updated_at, reviewed_at, review_note
     FROM studio_proposals
     WHERE user_id = ?
     ORDER BY updated_at DESC
     LIMIT ?`,
    [userId, limit]
  );
  return rows;
}

async function getProposalForUser(userId, proposalId) {
  await ensureBuilderTables();
  const row = await one(
    `SELECT * FROM studio_proposals WHERE id = ? AND user_id = ? LIMIT 1`,
    [proposalId, userId]
  );
  return mapProposal(row);
}

function validateSnapshot(snapshot) {
  const errors = [];
  if (!snapshot || typeof snapshot !== 'object') {
    return { ok: false, errors: ['invalid_snapshot'] };
  }
  if (!snapshot.database && !snapshot.modules && !snapshot.screens && !snapshot.workflows) {
    if (!Array.isArray(snapshot.files) || !snapshot.files.length) {
      errors.push('empty_snapshot');
    }
  }
  return { ok: errors.length === 0, errors };
}

async function createProposalDraft(userId, { title, summary, snapshot, workspaceId }) {
  await ensureBuilderTables();
  const ws = workspaceId
    ? await one('SELECT * FROM studio_workspaces WHERE id = ? AND owner_id = ? LIMIT 1', [workspaceId, userId])
    : await getOrCreateWorkspace(userId);
  if (!ws) {
    const err = new Error('workspace_not_found');
    err.code = 'workspace_not_found';
    throw err;
  }
  if (snapshot) {
    const check = validateSnapshot(snapshot);
    if (!check.ok) {
      const err = new Error('invalid_snapshot');
      err.code = 'invalid_snapshot';
      err.details = check.errors;
      throw err;
    }
  }
  const t = now();
  const id = `prop_${t}_${Math.random().toString(36).slice(2, 8)}`;
  await q(
    `INSERT INTO studio_proposals
     (id, workspace_id, user_id, title, summary, status, snapshot_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
    [
      id,
      ws.id,
      userId,
      String(title || 'Virtual Circle Proposal').slice(0, 200),
      String(summary || '').slice(0, 2000),
      snapshot ? JSON.stringify(snapshot) : null,
      t,
      t,
    ]
  );
  await recordProposalEvent(id, 'created');
  return getProposalForUser(userId, id);
}

async function updateProposalDraft(userId, proposalId, { title, summary, snapshot }) {
  await ensureBuilderTables();
  const row = await one(
    'SELECT * FROM studio_proposals WHERE id = ? AND user_id = ? LIMIT 1',
    [proposalId, userId]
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
  if (snapshot) {
    const check = validateSnapshot(snapshot);
    if (!check.ok) {
      const err = new Error('invalid_snapshot');
      err.code = 'invalid_snapshot';
      err.details = check.errors;
      throw err;
    }
  }
  const t = now();
  const nextStatus = row.status === 'rejected' ? 'draft' : row.status;
  await q(
    `UPDATE studio_proposals
     SET title = COALESCE(?, title),
         summary = COALESCE(?, summary),
         snapshot_json = COALESCE(?, snapshot_json),
         status = ?,
         updated_at = ?
     WHERE id = ? AND user_id = ?`,
    [
      title != null ? String(title).slice(0, 200) : null,
      summary != null ? String(summary).slice(0, 2000) : null,
      snapshot ? JSON.stringify(snapshot) : null,
      nextStatus,
      t,
      proposalId,
      userId,
    ]
  );
  await recordProposalEvent(proposalId, 'updated');
  return getProposalForUser(userId, proposalId);
}

async function submitProposal(userId, proposalId) {
  await ensureBuilderTables();
  const row = await one(
    'SELECT * FROM studio_proposals WHERE id = ? AND user_id = ? LIMIT 1',
    [proposalId, userId]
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
  const snapshot = parseJson(row.snapshot_json);
  const check = validateSnapshot(snapshot);
  if (!check.ok) {
    const err = new Error('invalid_snapshot');
    err.code = 'invalid_snapshot';
    err.details = check.errors;
    throw err;
  }
  const t = now();
  await q(
    `UPDATE studio_proposals
     SET status = 'submitted', updated_at = ?, review_note = NULL, reviewed_by = NULL, reviewed_at = NULL
     WHERE id = ?`,
    [t, proposalId]
  );
  const reviewReport = generateReviewReport(snapshot);
  await recordProposalEvent(proposalId, 'submitted', {
    collections: snapshot?.database?.collections?.length || 0,
    modules: snapshot?.modules?.length || 0,
    screens: snapshot?.screens?.length || 0,
    workflows: snapshot?.workflows?.length || 0,
    reviewReport,
  });
  const row2 = await getProposalForUser(userId, proposalId);
  if (row2) row2.reviewReport = reviewReport;
  return row2;
}

async function listProposalsForReview({ status = 'submitted', limit = 100 } = {}) {
  await ensureBuilderTables();
  const safeStatus = ['submitted', 'approved', 'rejected', 'draft', ''].includes(status) ? status : 'submitted';
  const params = [];
  let where = '1=1';
  if (safeStatus) {
    where = 'p.status = ?';
    params.push(safeStatus);
  }
  params.push(limit);
  return many(
    `SELECT p.id, p.workspace_id, p.user_id, p.title, p.summary, p.status,
            p.created_at, p.updated_at, p.reviewed_by, p.reviewed_at, p.review_note,
            u.display_name AS contributor_name, u.email AS contributor_email,
            w.name AS workspace_name
     FROM studio_proposals p
     LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN studio_workspaces w ON w.id = p.workspace_id
     WHERE ${where}
     ORDER BY CASE p.status WHEN 'submitted' THEN 0 ELSE 1 END, p.updated_at DESC
     LIMIT ?`,
    params
  );
}

async function getProposalForReview(proposalId) {
  await ensureBuilderTables();
  const row = await one(
    `SELECT p.*, u.display_name AS contributor_name, u.email AS contributor_email,
            w.name AS workspace_name
     FROM studio_proposals p
     LEFT JOIN users u ON u.id = p.user_id
     LEFT JOIN studio_workspaces w ON w.id = p.workspace_id
     WHERE p.id = ?
     LIMIT 1`,
    [proposalId]
  );
  return mapProposal(row);
}

async function reviewProposal({ proposalId, actorUserId, status, reviewNote }) {
  await ensureBuilderTables();
  const safeStatus = status === 'approved' || status === 'rejected' ? status : null;
  if (!safeStatus) {
    const err = new Error('invalid_status');
    err.code = 'invalid_status';
    throw err;
  }
  const row = await one('SELECT * FROM studio_proposals WHERE id = ? LIMIT 1', [proposalId]);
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
    `UPDATE studio_proposals
     SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ?`,
    [safeStatus, String(reviewNote || '').slice(0, 2000), actorUserId, t, t, proposalId]
  );
  await recordProposalEvent(proposalId, safeStatus, { reviewNote: reviewNote || '', by: actorUserId });
  return { proposal: await getProposalForReview(proposalId) };
}

module.exports = {
  ensureBuilderTables,
  getOrCreateWorkspace,
  updateWorkspace,
  listProposalsForUser,
  getProposalForUser,
  createProposalDraft,
  updateProposalDraft,
  submitProposal,
  listProposalsForReview,
  getProposalForReview,
  reviewProposal,
  validateSnapshot,
};
