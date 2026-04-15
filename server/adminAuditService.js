const crypto = require('crypto');
const { q } = require('./db');

function now() {
  return Date.now();
}

async function logAdminAction({
  actorUserId,
  action,
  targetType,
  targetId = null,
  metadata = null,
  traceId = null,
}) {
  const safeAction = String(action || '')
    .trim()
    .slice(0, 120);
  const safeTargetType = String(targetType || '')
    .trim()
    .slice(0, 60);
  if (!safeAction || !safeTargetType) return;
  await q(
    `INSERT INTO admin_audit_logs (
      id, actor_user_id, action, target_type, target_id, metadata_json, trace_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      actorUserId || null,
      safeAction,
      safeTargetType,
      targetId ? String(targetId).slice(0, 128) : null,
      metadata ? JSON.stringify(metadata) : null,
      traceId ? String(traceId).slice(0, 120) : null,
      now(),
    ]
  );
}

module.exports = { logAdminAction };
