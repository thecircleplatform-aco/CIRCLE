const crypto = require('crypto');
const { q } = require('./db');

function newId() {
  return crypto.randomUUID();
}

function now() {
  return Date.now();
}

async function createReport({
  reporterUserId,
  targetType,
  targetId,
  reason,
  details,
}) {
  const safeType =
    targetType === 'user' || targetType === 'message' || targetType === 'post'
      ? targetType
      : null;
  const safeTargetId = typeof targetId === 'string' ? targetId.trim().slice(0, 128) : '';
  const safeReason = typeof reason === 'string' ? reason.trim().slice(0, 120) : '';
  if (!safeType || !safeTargetId || !safeReason) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const safeDetails = typeof details === 'string' ? details.trim().slice(0, 1200) : null;
  const reportId = newId();
  await q(
    `INSERT INTO moderation_reports (
      id, reporter_user_id, target_type, target_id, reason, details, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [reportId, reporterUserId, safeType, safeTargetId, safeReason, safeDetails, now()]
  );
  return reportId;
}

module.exports = { createReport };
