const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const circleSpaceService = require('./circleSpaceService');

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function normalizeTitle(raw) {
  const t = String(raw || '').trim();
  if (t.length < 1) return 'Group';
  return t.slice(0, 80);
}

/**
 * @param {string} creatorId
 * @param {{ title: string, memberCircleIds: string[] }} body memberCircleIds = Circle IDs (e.g. CI…) to invite besides creator
 */
async function createUserGroup(creatorId, { title, memberCircleIds }) {
  const uid = String(creatorId || '').trim();
  if (uid.length < 8) {
    const e = new Error('unauthorized');
    e.code = 'unauthorized';
    throw e;
  }
  const peerIds = new Set();
  for (const raw of Array.isArray(memberCircleIds) ? memberCircleIds : []) {
    const cid = String(raw || '').trim();
    if (!cid) continue;
    const peer = await circleSpaceService.lookupUserByCircleId(cid);
    if (!peer?.id) continue;
    const pid = String(peer.id);
    if (pid === uid) continue;
    peerIds.add(pid);
  }
  const members = [uid, ...peerIds];
  if (members.length < 2) {
    const e = new Error('need_peer');
    e.code = 'need_peer';
    throw e;
  }
  if (members.length > 32) {
    const e = new Error('too_many_members');
    e.code = 'too_many_members';
    throw e;
  }

  const chatId = newId();
  const groupId = newId();
  const t = now();
  const ttl = normalizeTitle(title);

  await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, ttl, t]);
  await q(
    'INSERT INTO user_groups (id, chat_id, title, creator_user_id, created_at) VALUES (?, ?, ?, ?, ?)',
    [groupId, chatId, ttl, uid, t]
  );

  for (const m of members) {
    await messageService.addMember(chatId, m);
  }

  return { groupId, chatId, title: ttl, memberCount: members.length };
}

async function listUserGroupsForUser(userId, { limit = 40 } = {}) {
  const uid = String(userId || '').trim();
  if (uid.length < 8) return [];
  const lim = Math.min(80, Math.max(1, Number(limit) || 40));
  const rows = await many(
    `SELECT
        g.id AS group_id,
        g.chat_id,
        g.title,
        (SELECT COUNT(*)::bigint FROM chat_members cm WHERE cm.chat_id = g.chat_id) AS member_count,
        GREATEST(
          g.created_at,
          COALESCE((SELECT MAX(m.created_at) FROM messages m WHERE m.chat_id = g.chat_id AND m.deleted_at IS NULL), 0)
        )::bigint AS last_activity_at,
        (
          SELECT COUNT(*)::bigint
            FROM messages mu
           WHERE mu.chat_id = g.chat_id
             AND mu.deleted_at IS NULL
             AND mu.sender_id <> ?
             AND mu.created_at > COALESCE(
               (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                  FROM chat_members cm
                 WHERE cm.chat_id = g.chat_id AND cm.user_id = ?
                 LIMIT 1),
               0
             )
        ) AS unread_count,
        COALESCE(
          (SELECT m2.text FROM messages m2 WHERE m2.chat_id = g.chat_id AND m2.deleted_at IS NULL ORDER BY m2.created_at DESC LIMIT 1),
          ''
        ) AS last_message_text
       FROM user_groups g
       JOIN chat_members me ON me.chat_id = g.chat_id AND me.user_id = ?
      ORDER BY last_activity_at DESC
      LIMIT ?`,
    [uid, uid, uid, lim]
  );
  return rows.map((r) => ({
    groupId: String(r.group_id),
    chatId: String(r.chat_id),
    title: String(r.title || 'Group'),
    memberCount: Number(r.member_count || 0),
    lastActivityAt: Number(r.last_activity_at || 0),
    lastMessageText: String(r.last_message_text || ''),
    unreadCount: Number(r.unread_count || 0),
  }));
}

async function getUserGroupContext(viewerUserId, chatId) {
  const uid = String(viewerUserId || '').trim();
  const cid = String(chatId || '').trim();
  if (uid.length < 8 || !cid) return null;
  const row = await one(
    `SELECT g.id AS group_id, g.chat_id, g.title, g.creator_user_id,
            (SELECT COUNT(*)::bigint FROM chat_members cm WHERE cm.chat_id = g.chat_id) AS member_count
       FROM user_groups g
       JOIN chat_members me ON me.chat_id = g.chat_id AND me.user_id = ?
      WHERE g.chat_id = ?
      LIMIT 1`,
    [uid, cid]
  );
  if (!row) {
    const officialBroadcastService = require('./officialBroadcastService');
    if (await officialBroadcastService.isOfficialBroadcastChannelChat(cid)) {
      const member = await one(
        'SELECT 1 AS x FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1',
        [cid, uid]
      );
      if (!member) {
        await officialBroadcastService.ensureOfficialBroadcastMember(uid);
      }
      const channel = await officialBroadcastService.openOfficialBroadcastChannel(uid);
      const cntRow = await one('SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?', [
        cid,
      ]);
      return {
        groupId: officialBroadcastService.OFFICIAL_BROADCAST_PC_ID,
        chatId: cid,
        title: String(channel.title || 'Circle Official'),
        memberCount: Number(cntRow?.c || 0),
        isMember: true,
        isCreator: false,
        creatorUserId: officialBroadcastService.CIRCLE_OFFICIAL_USER_ID,
        isOfficialBroadcast: true,
      };
    }
    return null;
  }
  const creatorId = row.creator_user_id != null ? String(row.creator_user_id).trim() : '';
  return {
    groupId: String(row.group_id),
    chatId: String(row.chat_id),
    title: String(row.title || 'Group'),
    memberCount: Number(row.member_count || 0),
    isMember: true,
    isCreator: Boolean(creatorId && creatorId === uid),
    creatorUserId: creatorId || null,
  };
}

/**
 * Members with display info; null if viewer is not in the group chat.
 */
async function listUserGroupMembers(viewerUserId, chatId) {
  const uid = String(viewerUserId || '').trim();
  const chat = String(chatId || '').trim();
  if (uid.length < 8 || !chat) return null;
  const ok = await one('SELECT 1 AS x FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1', [
    chat,
    uid,
  ]);
  if (!ok) return null;
  const rows = await many(
    `SELECT u.id AS user_id,
            COALESCE(NULLIF(TRIM(u.display_name), ''), 'Member') AS display_name,
            NULLIF(TRIM(u.circle_id), '') AS circle_id,
            u.avatar_url AS avatar_url,
            COALESCE(NULLIF(TRIM(u.gender), ''), 'other') AS gender
       FROM chat_members cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.chat_id = ?
      ORDER BY LOWER(COALESCE(NULLIF(TRIM(u.display_name), ''), u.circle_id, u.id)) ASC`,
    [chat]
  );
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: String(r.display_name || 'Member'),
    circleId: r.circle_id ? String(r.circle_id).trim() : null,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    gender: String(r.gender || 'other').trim().toLowerCase(),
  }));
}

async function renameUserGroup(actorUserId, chatId, rawTitle) {
  const actor = String(actorUserId || '').trim();
  const chat = String(chatId || '').trim();
  if (actor.length < 8 || !chat) {
    const e = new Error('bad_request');
    e.code = 'bad_request';
    throw e;
  }
  const g = await one(
    'SELECT id, creator_user_id FROM user_groups WHERE chat_id = ? LIMIT 1',
    [chat]
  );
  if (!g) {
    const e = new Error('not_found');
    e.code = 'not_found';
    throw e;
  }
  const creatorId = g.creator_user_id != null ? String(g.creator_user_id).trim() : '';
  if (!creatorId || creatorId !== actor) {
    const e = new Error('not_creator');
    e.code = 'not_creator';
    throw e;
  }
  const ttl = normalizeTitle(rawTitle);
  const gid = String(g.id);
  await q('UPDATE user_groups SET title = ? WHERE id = ?', [ttl, gid]);
  await q('UPDATE chats SET title = ? WHERE id = ?', [ttl, chat]);
  return { title: ttl };
}

async function addMemberToUserGroup(actorUserId, chatId, peerCircleIdRaw) {
  const actor = String(actorUserId || '').trim();
  const chat = String(chatId || '').trim();
  if (actor.length < 8 || !chat) {
    const e = new Error('bad_request');
    e.code = 'bad_request';
    throw e;
  }
  const ok = await one(
    `SELECT 1 AS x FROM user_groups g
      JOIN chat_members me ON me.chat_id = g.chat_id AND me.user_id = ?
     WHERE g.chat_id = ? LIMIT 1`,
    [actor, chat]
  );
  if (!ok) {
    const e = new Error('not_member');
    e.code = 'not_member';
    throw e;
  }
  const peer = await circleSpaceService.lookupUserByCircleId(peerCircleIdRaw);
  if (!peer?.id) {
    const e = new Error('peer_not_found');
    e.code = 'peer_not_found';
    throw e;
  }
  const pid = String(peer.id);
  if (pid === actor) {
    const e = new Error('bad_peer');
    e.code = 'bad_peer';
    throw e;
  }
  const cntRow = await one(
    'SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?',
    [chat]
  );
  const c = Number(cntRow?.c || 0);
  if (c >= 32) {
    const e = new Error('too_many_members');
    e.code = 'too_many_members';
    throw e;
  }
  await messageService.addMember(chat, pid);
  const after = await one('SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?', [chat]);
  return { memberCount: Number(after?.c || 0) };
}

async function leaveUserGroup(userId, chatId) {
  const uid = String(userId || '').trim();
  const chat = String(chatId || '').trim();
  if (uid.length < 8 || !chat) {
    const e = new Error('bad_request');
    e.code = 'bad_request';
    throw e;
  }
  const g = await one('SELECT id FROM user_groups WHERE chat_id = ? LIMIT 1', [chat]);
  if (!g) {
    const e = new Error('not_found');
    e.code = 'not_found';
    throw e;
  }
  await q('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?', [chat, uid]);
  const left = await one('SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?', [chat]);
  if (Number(left?.c || 0) === 0) {
    await q('DELETE FROM chats WHERE id = ?', [chat]);
  }
  return { ok: true };
}

module.exports = {
  createUserGroup,
  listUserGroupsForUser,
  getUserGroupContext,
  listUserGroupMembers,
  renameUserGroup,
  addMemberToUserGroup,
  leaveUserGroup,
};
