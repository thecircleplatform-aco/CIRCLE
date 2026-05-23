const crypto = require('crypto');
const { many, q } = require('./db');

function newId() {
  return crypto.randomUUID();
}

function now() {
  return Date.now();
}

function vapidConfigured() {
  const pub = String(process.env.VAPID_PUBLIC_KEY || process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '').trim();
  const priv = String(process.env.VAPID_PRIVATE_KEY || process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
  return pub.length > 10 && priv.length > 10;
}

let webpush = null;
function getWebPush() {
  if (webpush) return webpush;
  if (!vapidConfigured()) return null;
  try {
    // eslint-disable-next-line global-require, import/no-extraneous-dependencies
    webpush = require('web-push');
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || 'mailto:support@circle.app',
      process.env.VAPID_PUBLIC_KEY || process.env.WEB_PUSH_VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY || process.env.WEB_PUSH_VAPID_PRIVATE_KEY
    );
    return webpush;
  } catch (e) {
    console.warn('[web-push] web-push package not installed', e?.message);
    return null;
  }
}

async function upsertWebSubscription(userId, subscription) {
  const uid = String(userId || '').trim();
  const endpoint = String(subscription?.endpoint || '').trim();
  const keys = subscription?.keys || {};
  const p256dh = String(keys.p256dh || '').trim();
  const auth = String(keys.auth || '').trim();
  if (!uid || !endpoint || !p256dh || !auth) return { ok: false, error: 'invalid_subscription' };
  await q(
    `INSERT INTO web_push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, endpoint) DO UPDATE SET
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth`,
    [newId(), uid, endpoint, p256dh, auth, now()]
  );
  return { ok: true };
}

async function removeWebSubscription(userId, endpoint) {
  const uid = String(userId || '').trim();
  const ep = String(endpoint || '').trim();
  if (!uid || !ep) return { ok: false };
  await q(`DELETE FROM web_push_subscriptions WHERE user_id = ? AND endpoint = ?`, [uid, ep]);
  return { ok: true };
}

async function listUserWebSubscriptions(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  return many(
    `SELECT endpoint, p256dh, auth FROM web_push_subscriptions WHERE user_id = ?`,
    [uid]
  );
}

async function sendWebPushToUser(userId, payload) {
  const wp = getWebPush();
  if (!wp) return { sent: 0, skipped: 'not_configured' };
  const subs = await listUserWebSubscriptions(userId);
  let sent = 0;
  const body = JSON.stringify(payload);
  for (const row of subs) {
    try {
      await wp.sendNotification(
        {
          endpoint: row.endpoint,
          keys: { p256dh: row.p256dh, auth: row.auth },
        },
        body
      );
      sent += 1;
    } catch (e) {
      console.warn('[web-push] send failed', e?.statusCode || e?.message);
      if (e?.statusCode === 410 || e?.statusCode === 404) {
        await q(`DELETE FROM web_push_subscriptions WHERE endpoint = ?`, [row.endpoint]);
      }
    }
  }
  return { sent };
}

module.exports = {
  vapidConfigured,
  upsertWebSubscription,
  removeWebSubscription,
  sendWebPushToUser,
};
