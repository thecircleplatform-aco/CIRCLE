const crypto = require('crypto');
const { many, q } = require('./db');

function newId() {
  return crypto.randomUUID();
}

function now() {
  return Date.now();
}

async function createNotification({ userId, kind, title, body, actorUserId }) {
  await q(
    `INSERT INTO notifications (id, user_id, kind, title, body, actor_user_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [newId(), userId, kind, title, body || null, actorUserId || null, now()]
  );
}

async function listNotifications({ userId, limit = 30 }) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const rows = await many(
    `SELECT id, kind, title, body, actor_user_id, is_read, created_at
     FROM notifications
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ?`,
    [userId, lim]
  );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    title: r.title,
    body: r.body,
    actorUserId: r.actor_user_id,
    isRead: Number(r.is_read || 0) === 1,
    createdAt: Number(r.created_at || 0),
  }));
}

module.exports = {
  createNotification,
  listNotifications,
};
