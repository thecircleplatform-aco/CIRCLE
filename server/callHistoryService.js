const crypto = require('crypto');
const { many, q } = require('./db');

function newId() {
  return crypto.randomUUID();
}

async function recordCallHistory(row) {
  const userId = String(row.userId || '').trim();
  if (!userId) return null;
  const id = row.id || `ch-${newId()}`;
  const now = Date.now();
  const startedAt = Number(row.startedAt ?? now);
  const endedAt = row.endedAt != null ? Number(row.endedAt) : null;
  const durationSeconds =
    row.durationSeconds != null
      ? Number(row.durationSeconds)
      : endedAt != null
        ? Math.max(0, Math.floor((endedAt - startedAt) / 1000))
        : 0;
  await q(
    `INSERT INTO call_history (
      id, user_id, kind, room_id, meeting_id, peer_user_id, circle_id,
      started_at, ended_at, outcome, duration_seconds
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      String(row.kind || 'voice').slice(0, 24),
      row.roomId ? String(row.roomId) : null,
      row.meetingId ? String(row.meetingId) : null,
      row.peerUserId ? String(row.peerUserId) : null,
      row.circleId ? String(row.circleId) : null,
      startedAt,
      endedAt,
      String(row.outcome || 'completed').slice(0, 24),
      durationSeconds,
    ]
  );
  return { id, userId, startedAt, endedAt, outcome: row.outcome || 'completed', durationSeconds };
}

async function listCallHistory(userId, { limit = 50 } = {}) {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  const cap = Math.min(100, Math.max(1, Number(limit) || 50));
  const rows = await many(
    `SELECT id, kind, room_id, meeting_id, peer_user_id, circle_id,
            started_at, ended_at, outcome, duration_seconds
       FROM call_history
      WHERE user_id = ?
      ORDER BY started_at DESC
      LIMIT ?`,
    [uid, cap]
  );
  return rows.map((r) => ({
    id: String(r.id),
    kind: String(r.kind || 'voice'),
    roomId: r.room_id ? String(r.room_id) : null,
    meetingId: r.meeting_id ? String(r.meeting_id) : null,
    peerUserId: r.peer_user_id ? String(r.peer_user_id) : null,
    circleId: r.circle_id ? String(r.circle_id) : null,
    startedAt: Number(r.started_at || 0),
    endedAt: r.ended_at != null ? Number(r.ended_at) : null,
    outcome: String(r.outcome || 'completed'),
    durationSeconds: Number(r.duration_seconds || 0),
  }));
}

module.exports = { recordCallHistory, listCallHistory };
