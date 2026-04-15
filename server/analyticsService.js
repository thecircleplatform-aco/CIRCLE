const crypto = require('crypto');
const { q } = require('./db');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

async function trackEvent({ userId, eventName, payload }) {
  const safeName = typeof eventName === 'string' ? eventName.trim().slice(0, 120) : '';
  if (!safeName) return;
  await q(
    `INSERT INTO analytics_events (id, user_id, event_name, event_payload, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [newId(), userId || null, safeName, payload ? JSON.stringify(payload) : null, now()]
  );
}

module.exports = { trackEvent };
