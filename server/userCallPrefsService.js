const { one, q } = require('./db');

/** @typedef {'everyone'|'circles_only'|'nobody'} IncomingPolicy */

function asBool(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  const n = Number(v);
  return n === 1;
}

function defaults() {
  return {
    incoming_policy: /** @type {IncomingPolicy} */ ('everyone'),
    low_data: false,
    auto_speaker: false,
    camera_default_on: true,
    save_call_history: true,
    updated_at: 0,
  };
}

function normalizeRow(row) {
  if (!row) return { ...defaults() };
  const pol = String(row.incoming_policy || 'everyone');
  const incoming_policy =
    pol === 'nobody' || pol === 'circles_only' || pol === 'everyone' ? pol : 'everyone';
  return {
    incoming_policy,
    low_data: asBool(row.low_data),
    auto_speaker: asBool(row.auto_speaker),
    camera_default_on: asBool(row.camera_default_on),
    save_call_history: asBool(row.save_call_history),
    updated_at: Number(row.updated_at) || 0,
  };
}

function toApi(p) {
  return {
    incomingPolicy: p.incoming_policy,
    lowData: p.low_data,
    autoSpeaker: p.auto_speaker,
    cameraDefaultOn: p.camera_default_on,
    saveCallHistory: p.save_call_history,
    updatedAt: p.updated_at,
  };
}

async function getUserCallPrefs(userId) {
  const row = await one(`SELECT * FROM user_call_prefs WHERE user_id = ? LIMIT 1`, [userId]);
  return normalizeRow(row);
}

/**
 * @param {string} callerId
 * @param {string} calleeId
 */
async function assertCalleeAllowsIncomingCall(callerId, calleeId) {
  const p = await getUserCallPrefs(calleeId);
  if (p.incoming_policy === 'nobody') {
    return { ok: false, error: 'callee_incoming_disabled', status: 403 };
  }
  if (p.incoming_policy === 'circles_only') {
    const link = await one(
      `SELECT 1 AS ok FROM follows
       WHERE (follower_user_id = ? AND target_user_id = ?)
          OR (follower_user_id = ? AND target_user_id = ?)
       LIMIT 1`,
      [calleeId, callerId, callerId, calleeId]
    );
    if (!link) {
      return { ok: false, error: 'callee_circles_only', status: 403 };
    }
  }
  return { ok: true };
}

/**
 * If either party opted out of call history, skip DM system lines for this call.
 * @param {string} callerId
 * @param {string} calleeId
 */
async function shouldSkipCallHistorySystemLine(callerId, calleeId) {
  const a = await getUserCallPrefs(callerId);
  const b = await getUserCallPrefs(calleeId);
  return !a.save_call_history || !b.save_call_history;
}

function pickIncomingPolicy(body) {
  const raw =
    typeof body?.incomingPolicy === 'string'
      ? body.incomingPolicy
      : typeof body?.incoming_policy === 'string'
        ? body.incoming_policy
        : '';
  const v = raw.trim();
  if (v === 'everyone' || v === 'circles_only' || v === 'nobody') return v;
  return null;
}

function pickBool(body, camel, snake) {
  if (typeof body[camel] === 'boolean') return body[camel];
  if (typeof body[snake] === 'boolean') return body[snake];
  if (body[camel] === 0 || body[camel] === 1) return body[camel] === 1;
  if (body[snake] === 0 || body[snake] === 1) return body[snake] === 1;
  return undefined;
}

/**
 * @param {string} userId
 * @param {Record<string, unknown>} body
 */
async function patchUserCallPrefs(userId, body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const cur = await getUserCallPrefs(userId);
  const next = { ...cur };
  const pol = pickIncomingPolicy(input);
  if (pol) next.incoming_policy = pol;
  const ld = pickBool(input, 'lowData', 'low_data');
  if (typeof ld === 'boolean') next.low_data = ld;
  const sp = pickBool(input, 'autoSpeaker', 'auto_speaker');
  if (typeof sp === 'boolean') next.auto_speaker = sp;
  const cam = pickBool(input, 'cameraDefaultOn', 'camera_default_on');
  if (typeof cam === 'boolean') next.camera_default_on = cam;
  const hist = pickBool(input, 'saveCallHistory', 'save_call_history');
  if (typeof hist === 'boolean') next.save_call_history = hist;

  const now = Date.now();
  await q(
    `INSERT INTO user_call_prefs (
        user_id, incoming_policy, low_data, auto_speaker, camera_default_on, save_call_history, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET
        incoming_policy = EXCLUDED.incoming_policy,
        low_data = EXCLUDED.low_data,
        auto_speaker = EXCLUDED.auto_speaker,
        camera_default_on = EXCLUDED.camera_default_on,
        save_call_history = EXCLUDED.save_call_history,
        updated_at = EXCLUDED.updated_at`,
    [
      userId,
      next.incoming_policy,
      next.low_data ? 1 : 0,
      next.auto_speaker ? 1 : 0,
      next.camera_default_on ? 1 : 0,
      next.save_call_history ? 1 : 0,
      now,
    ]
  );
  return toApi({ ...next, updated_at: now });
}

module.exports = {
  getUserCallPrefs,
  toApi,
  assertCalleeAllowsIncomingCall,
  shouldSkipCallHistorySystemLine,
  patchUserCallPrefs,
};
