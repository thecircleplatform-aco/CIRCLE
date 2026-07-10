/**
 * Phase 3 — merge queue for approved Studio submissions (internal team applies to canonical repo).
 */
const fs = require('fs');
const path = require('path');
const { q, one, many } = require('../db');

const QUEUE_DIR = path.resolve(__dirname, '../../Studio/.data/merge-queue');

function ensureQueueDir() {
  fs.mkdirSync(QUEUE_DIR, { recursive: true });
}

async function ensureMergeTables() {
  await q(`
    CREATE TABLE IF NOT EXISTS studio_merge_queue (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      payload_json TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
}

async function enqueueMerge({ submissionId, changeset, compiledHooks, teamMember }) {
  await ensureMergeTables();
  ensureQueueDir();
  const id = `merge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const t = Date.now();
  const payload = {
    submissionId,
    changeset,
    compiledHooks,
    teamMember,
    phase: 3,
    note: 'Awaiting Circle team merge to canonical client/ (automated CI in future)',
  };
  const filePath = path.join(QUEUE_DIR, `${id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  await q(
    `INSERT INTO studio_merge_queue (id, submission_id, status, payload_json, created_at, updated_at)
     VALUES (?, ?, 'queued', ?, ?, ?)`,
    [id, submissionId, JSON.stringify(payload), t, t]
  );
  return { id, filePath, status: 'queued' };
}

async function listMergeQueue(limit = 50) {
  await ensureMergeTables();
  return many(
    `SELECT id, submission_id, status, created_at, updated_at
     FROM studio_merge_queue
     ORDER BY created_at DESC
     LIMIT ?`,
    [limit]
  );
}

async function getMergeJob(id) {
  await ensureMergeTables();
  const row = await one('SELECT * FROM studio_merge_queue WHERE id = ? LIMIT 1', [id]);
  if (row?.payload_json) {
    try {
      row.payload = JSON.parse(row.payload_json);
    } catch {
      row.payload = null;
    }
  }
  return row;
}

const TRUSTED_EXTENSIONS = [
  {
    id: 'ui-theme-pack',
    name: 'UI Theme Pack',
    tier: 'T1',
    description: 'Theme tokens and locale strings',
    status: 'available',
  },
  {
    id: 'logic-hooks',
    name: 'Logic Hooks',
    tier: 'T2',
    description: 'Declarative backend hooks compiled on approve',
    status: 'available',
  },
  {
    id: 'feature-module',
    name: 'Feature Module',
    tier: 'T3',
    description: 'Trusted extensions in client/src/extensions (invite only)',
    status: 'invite_only',
  },
];

function listTrustedExtensions() {
  return TRUSTED_EXTENSIONS;
}

module.exports = {
  enqueueMerge,
  listMergeQueue,
  getMergeJob,
  listTrustedExtensions,
};
