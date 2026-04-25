const crypto = require('crypto');
const { one, many, q } = require('./db');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

async function isPrivateDmChat(chatId) {
  const row = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  return Boolean(row);
}

async function effectiveAutoDeleteSec(chatId) {
  if (!(await isPrivateDmChat(chatId))) return 0;
  const rows = await many('SELECT auto_delete_sec FROM dm_chat_member_prefs WHERE chat_id = ?', [
    chatId,
  ]);
  const secs = rows.map((r) => Number(r.auto_delete_sec || 0)).filter((s) => s > 0);
  if (!secs.length) return 0;
  return Math.min(...secs);
}

async function effectiveDisableSharing(chatId) {
  if (!(await isPrivateDmChat(chatId))) return false;
  const rows = await many('SELECT disable_sharing FROM dm_chat_member_prefs WHERE chat_id = ?', [
    chatId,
  ]);
  return rows.some((r) => Number(r.disable_sharing || 0) === 1);
}

async function purgeExpiredForDmChat(chatId) {
  const sec = await effectiveAutoDeleteSec(chatId);
  if (!sec) return { deleted: 0 };
  const cutoff = Date.now() - sec * 1000;
  const result = await q(
    `DELETE FROM messages
      WHERE chat_id = ?
        AND created_at < ?
        AND (deleted_at IS NULL OR deleted_at = 0)`,
    [chatId, cutoff]
  );
  return { deleted: Number(result.rowCount || 0) };
}

async function runPurgeAllPrivateDmChats() {
  const rows = await many('SELECT chat_id FROM private_chats', []);
  let total = 0;
  for (const r of rows) {
    const out = await purgeExpiredForDmChat(String(r.chat_id));
    total += out.deleted;
  }
  return { deletedMessages: total, chats: rows.length };
}

async function assertChatMember(userId, chatId) {
  const row = await one(
    'SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1',
    [chatId, userId]
  );
  if (!row) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
}

/**
 * @param {object} opts
 * @param {number} [opts.autoDeleteSec] 0 = off
 * @param {boolean} [opts.disableSharing]
 */
async function upsertMemberPref(userId, chatId, opts) {
  await assertChatMember(userId, chatId);
  if (!(await isPrivateDmChat(chatId))) {
    const err = new Error('NOT_DM');
    err.code = 'NOT_DM';
    throw err;
  }
  const t = now();
  const existing = await one(
    'SELECT auto_delete_sec, disable_sharing, hidden_from_list FROM dm_chat_member_prefs WHERE chat_id = ? AND user_id = ?',
    [chatId, userId]
  );
  const prevAuto = Number(existing?.auto_delete_sec || 0);
  const prevShare = Number(existing?.disable_sharing || 0) === 1 ? 1 : 0;
  const prevHidden = Number(existing?.hidden_from_list || 0) === 1 ? 1 : 0;
  const nextAuto =
    typeof opts.autoDeleteSec === 'number' && Number.isFinite(opts.autoDeleteSec)
      ? Math.max(0, Math.min(604800, Math.round(opts.autoDeleteSec)))
      : prevAuto;
  const nextShare =
    typeof opts.disableSharing === 'boolean' ? (opts.disableSharing ? 1 : 0) : prevShare;
  const nextHidden =
    typeof opts.hiddenFromList === 'boolean' ? (opts.hiddenFromList ? 1 : 0) : prevHidden;
  await q(
    `INSERT INTO dm_chat_member_prefs (chat_id, user_id, auto_delete_sec, disable_sharing, hidden_from_list, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (chat_id, user_id)
     DO UPDATE SET
       auto_delete_sec = EXCLUDED.auto_delete_sec,
       disable_sharing = EXCLUDED.disable_sharing,
       hidden_from_list = EXCLUDED.hidden_from_list,
       updated_at = EXCLUDED.updated_at`,
    [chatId, userId, nextAuto, nextShare, nextHidden, t]
  );
}

/** Hide or restore this 1:1 DM on the viewer’s chat list (server-backed). */
async function setHiddenFromList(userId, chatId, hidden) {
  await assertChatMember(userId, chatId);
  if (!(await isPrivateDmChat(chatId))) {
    const err = new Error('NOT_DM');
    err.code = 'NOT_DM';
    throw err;
  }
  const t = now();
  const existing = await one(
    'SELECT auto_delete_sec, disable_sharing FROM dm_chat_member_prefs WHERE chat_id = ? AND user_id = ?',
    [chatId, userId]
  );
  const auto = Number(existing?.auto_delete_sec || 0);
  const share = Number(existing?.disable_sharing || 0) === 1 ? 1 : 0;
  const hid = hidden ? 1 : 0;
  await q(
    `INSERT INTO dm_chat_member_prefs (chat_id, user_id, auto_delete_sec, disable_sharing, hidden_from_list, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (chat_id, user_id)
     DO UPDATE SET
       hidden_from_list = EXCLUDED.hidden_from_list,
       updated_at = EXCLUDED.updated_at`,
    [chatId, userId, auto, share, hid, t]
  );
}

async function getSummaryForViewer(chatId, viewerUserId) {
  const my = await one(
    'SELECT auto_delete_sec, disable_sharing FROM dm_chat_member_prefs WHERE chat_id = ? AND user_id = ?',
    [chatId, viewerUserId]
  );
  const pc = await one('SELECT is_secret FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  const effDel = await effectiveAutoDeleteSec(chatId);
  const effShare = await effectiveDisableSharing(chatId);
  return {
    effectiveAutoDeleteSec: effDel,
    effectiveDisableSharing: effShare,
    myAutoDeleteSec: Number(my?.auto_delete_sec || 0),
    myDisableSharing: Number(my?.disable_sharing || 0) === 1,
    isSecret: Number(pc?.is_secret || 0) === 1,
  };
}

async function markSecretChat(chatId, userId) {
  await assertChatMember(userId, chatId);
  if (!(await isPrivateDmChat(chatId))) {
    const err = new Error('NOT_DM');
    err.code = 'NOT_DM';
    throw err;
  }
  await q('UPDATE private_chats SET is_secret = 1, updated_at = ? WHERE chat_id = ?', [
    now(),
    chatId,
  ]);
}

async function recordGift({ chatId, fromUserId, toUserId, emoji, note }) {
  await assertChatMember(fromUserId, chatId);
  await assertChatMember(toUserId, chatId);
  if (!(await isPrivateDmChat(chatId))) {
    const err = new Error('NOT_DM');
    err.code = 'NOT_DM';
    throw err;
  }
  const e = typeof emoji === 'string' && emoji.trim() ? emoji.trim().slice(0, 16) : '🎁';
  const n = typeof note === 'string' ? note.trim().slice(0, 240) : '';
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO dm_gifts (id, chat_id, from_user_id, to_user_id, emoji, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, chatId, fromUserId, toUserId, e || '🎁', n || null, t]
  );
  return { giftId: id };
}

module.exports = {
  isPrivateDmChat,
  effectiveAutoDeleteSec,
  effectiveDisableSharing,
  purgeExpiredForDmChat,
  runPurgeAllPrivateDmChats,
  upsertMemberPref,
  setHiddenFromList,
  getSummaryForViewer,
  markSecretChat,
  recordGift,
};
