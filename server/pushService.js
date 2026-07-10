const crypto = require('crypto');
const { one, many, q } = require('./db');

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const GHOST_AGENT_ID = 'ghost-agent';
const EDDIE_AGENT_ID = 'eddie-agent';

function newId() {
  return crypto.randomUUID();
}

function now() {
  return Date.now();
}

function isExpoPushToken(token) {
  const t = String(token || '').trim();
  return t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken');
}

async function upsertExpoPushToken(userId, expoPushToken, platform) {
  const token = String(expoPushToken || '').trim();
  if (!userId || !isExpoPushToken(token)) return { ok: false, reason: 'invalid_token' };
  const plat = typeof platform === 'string' ? platform.trim().slice(0, 24) : '';
  const t = now();
  await q(
    `INSERT INTO push_device_tokens (id, user_id, expo_push_token, platform, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (expo_push_token) DO UPDATE SET
       user_id = EXCLUDED.user_id,
       platform = EXCLUDED.platform,
       updated_at = EXCLUDED.updated_at`,
    [newId(), userId, token, plat || null, t]
  );
  return { ok: true };
}

async function removeExpoPushToken(userId, expoPushToken) {
  const token = String(expoPushToken || '').trim();
  if (!userId || !token) return { ok: false };
  await q(`DELETE FROM push_device_tokens WHERE user_id = ? AND expo_push_token = ?`, [userId, token]);
  return { ok: true };
}

async function listUserPushTokens(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  const rows = await many(
    `SELECT expo_push_token, platform, updated_at
       FROM push_device_tokens
      WHERE user_id = ?
      ORDER BY updated_at DESC
      LIMIT 20`,
    [uid]
  );
  return rows.map((r) => ({
    expoPushToken: String(r.expo_push_token || ''),
    platform: r.platform ? String(r.platform) : null,
    updatedAt: Number(r.updated_at || 0),
  }));
}

async function listPushTokensForUserIds(userIds) {
  const ids = [...new Set(userIds.filter((u) => typeof u === 'string' && u.length >= 8))];
  if (!ids.length) return [];
  const placeholders = ids.map(() => '?').join(', ');
  return many(
    `SELECT expo_push_token, user_id, platform FROM push_device_tokens WHERE user_id IN (${placeholders})`,
    ids
  );
}

async function userIdsWithSocketInChat(io, chatId) {
  const out = new Set();
  if (!io || !chatId) return out;
  try {
    const sockets = await io.in(`chat:${chatId}`).fetchSockets();
    for (const s of sockets) {
      const uid = typeof s.data?.userId === 'string' ? s.data.userId.trim() : '';
      if (uid.length >= 8) out.add(uid);
    }
  } catch (e) {
    console.warn('[push] fetchSockets', e instanceof Error ? e.message : e);
  }
  return out;
}

async function chatNavHintsForRecipient(chatId, recipientUserId) {
  const support = await one(`SELECT user_id FROM support_threads WHERE chat_id = ? LIMIT 1`, [chatId]);
  if (support) {
    return { chatMode: 'dm', targetId: `support:${String(support.user_id || '')}` };
  }
  const dm = await one(
    `SELECT user1_id, user2_id FROM private_chats WHERE chat_id = ? LIMIT 1`,
    [chatId]
  );
  if (dm) {
    const a = String(dm.user1_id || '');
    const b = String(dm.user2_id || '');
    const peer = recipientUserId === a ? b : a;
    return { chatMode: 'dm', targetId: peer.length >= 8 ? peer : '' };
  }
  const circle = await one(
    `SELECT slug, id FROM circles WHERE chat_id = ? LIMIT 1`,
    [chatId]
  );
  if (circle) {
    const slug = typeof circle.slug === 'string' ? circle.slug.trim() : '';
    const id = typeof circle.id === 'string' ? circle.id.trim() : '';
    const targetId = slug || id || 'main';
    return { chatMode: 'circle', targetId };
  }
  const pcChannel = await one(
    `SELECT pc.id AS private_circle_id FROM private_circle_channels pcc
      JOIN private_circles pc ON pc.id = pcc.private_circle_id
     WHERE pcc.chat_id = ? LIMIT 1`,
    [chatId]
  );
  if (pcChannel?.private_circle_id) {
    return { chatMode: 'privateCircle', targetId: `private-circle:${String(pcChannel.private_circle_id)}` };
  }
  const ug = await one(`SELECT 1 AS ok FROM user_groups WHERE chat_id = ? LIMIT 1`, [chatId]);
  if (ug) {
    return { chatMode: 'group', targetId: String(chatId) };
  }
  const chat = await one(`SELECT id, title FROM chats WHERE id = ? LIMIT 1`, [chatId]);
  if (chat && String(chat.id) === 'circle-main') {
    return { chatMode: 'circle', targetId: 'main' };
  }
  return { chatMode: 'circle', targetId: chatId };
}

async function notificationTitleForChat(chatId) {
  const support = await one(`SELECT 1 AS ok FROM support_threads WHERE chat_id = ? LIMIT 1`, [chatId]);
  if (support) return 'Support';
  const dm = await one(`SELECT 1 AS ok FROM private_chats WHERE chat_id = ? LIMIT 1`, [chatId]);
  if (dm) return 'Direct message';
  const pc = await one(
    `SELECT pc.title AS pc_title, pcc.title AS channel_title
       FROM private_circle_channels pcc
       JOIN private_circles pc ON pc.id = pcc.private_circle_id
      WHERE pcc.chat_id = ?
      LIMIT 1`,
    [chatId]
  );
  if (pc?.pc_title) {
    const t = String(pc.pc_title).trim();
    const ch = pc.channel_title ? String(pc.channel_title).trim() : '';
    return ch ? `${t} · ${ch}`.slice(0, 80) : t.slice(0, 80);
  }
  const row = await one(
    `SELECT c.title AS circle_title, ch.title AS chat_title
       FROM chats ch
       LEFT JOIN circles c ON c.chat_id = ch.id
      WHERE ch.id = ?
      LIMIT 1`,
    [chatId]
  );
  if (row && row.circle_title) return String(row.circle_title).trim().slice(0, 80) || 'Circle';
  if (row && row.chat_title) return String(row.chat_title).trim().slice(0, 80) || 'Circle';
  return 'Circle';
}

/**
 * Targeted Expo push for private-circle events (mentions, events, voice).
 */
async function sendPrivateCirclePush({ userIds, title, subtitle, body, data, io, chatId }) {
  const ids = [...new Set((userIds || []).filter((u) => typeof u === 'string' && u.length >= 8))];
  if (!ids.length) return;
  let skip = new Set();
  if (io && chatId) {
    skip = await userIdsWithSocketInChat(io, chatId);
  }
  const targets = ids.filter((uid) => !skip.has(uid));
  if (!targets.length) return;
  const tokenRows = await listPushTokensForUserIds(targets);
  const rowsWithTokens = tokenRows.filter((r) => isExpoPushToken(r.expo_push_token));
  if (!rowsWithTokens.length) return;
  const messages = rowsWithTokens.map((tr) => ({
    to: String(tr.expo_push_token),
    sound: 'default',
    title: String(title || 'Private Circle').slice(0, 80),
    subtitle: subtitle ? String(subtitle).slice(0, 80) : undefined,
    body: String(body || '').slice(0, 180),
    data: data || {},
  }));
  for (let i = 0; i < messages.length; i += 100) {
    await sendExpoPushChunk(messages.slice(i, i + 100));
  }
}

function bodyPreviewFromRow(row, { forUserId } = {}) {
  const r = row || {};
  const type = String(r.type || '');
  const sid = String(r.sender_id || '');
  const senderPrivateAgent =
    (sid === GHOST_AGENT_ID || sid === EDDIE_AGENT_ID) &&
    typeof r.ghost_requester_id === 'string' &&
    r.ghost_requester_id.trim().length >= 8;
  const ghostReq =
    typeof r.ghost_requester_id === 'string' && r.ghost_requester_id.trim().length >= 8
      ? r.ghost_requester_id.trim()
      : null;
  const ghostPublic = Number(r.ghost_public || 0) === 1;
  if (senderPrivateAgent && ghostReq && !ghostPublic && forUserId && forUserId !== ghostReq) {
    return sid === EDDIE_AGENT_ID ? 'New secured Rivenn reply' : 'New secured Ghost reply';
  }
  const userAgentCmd =
    ghostReq &&
    String(r.sender_id || '') === ghostReq &&
    /^\s*\/(?:ghost|ghist|eddie|rivenn)\b/i.test(String(r.text || ''));
  if (userAgentCmd && !ghostPublic && forUserId && forUserId !== String(r.sender_id || '')) {
    return 'Secured agent command';
  }
  if (type === 'text') {
    const text = String(r.text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    return text || 'New message';
  }
  if (type === 'voice') return 'Voice message';
  if (type === 'image') return 'Photo';
  if (type === 'video') return 'Video';
  if (type === 'location') return 'Location';
  if (type === 'document') return 'File';
  return 'New message';
}

async function pollQuestionForMessage(messageId) {
  const poll = await one(`SELECT question FROM chat_polls WHERE message_id = ? LIMIT 1`, [messageId]);
  if (!poll || typeof poll.question !== 'string') return null;
  const qn = poll.question.trim().slice(0, 120);
  return qn || null;
}

async function recipientUserIdsForPush(chatId, senderId, row) {
  const sid = String(row.sender_id || '');
  const ghostReq =
    typeof row.ghost_requester_id === 'string' && row.ghost_requester_id.trim().length >= 8
      ? row.ghost_requester_id.trim()
      : null;
  const ghostPublic = Number(row.ghost_public || 0) === 1;

  const userPrivateAgentCmd =
    ghostReq &&
    !ghostPublic &&
    sid === ghostReq &&
    /^\s*\/(?:ghost|ghist|eddie|rivenn)\b/i.test(String(row.text || ''));
  if (userPrivateAgentCmd) {
    return [];
  }

  const senderPrivateAgent =
    (sid === GHOST_AGENT_ID || sid === EDDIE_AGENT_ID) && !ghostPublic && ghostReq;
  if (senderPrivateAgent) {
    const m = await one(
      `SELECT cm.user_id
         FROM chat_members cm
         INNER JOIN users u ON u.id = cm.user_id
        WHERE cm.chat_id = ? AND cm.user_id = ? AND u.notify_messages = 1
        LIMIT 1`,
      [chatId, ghostReq]
    );
    return m?.user_id ? [String(m.user_id)] : [];
  }

  const rows = await many(
    `SELECT cm.user_id
       FROM chat_members cm
       INNER JOIN users u ON u.id = cm.user_id
      WHERE cm.chat_id = ?
        AND cm.user_id <> ?
        AND u.notify_messages = 1`,
    [chatId, senderId]
  );
  return rows.map((r) => String(r.user_id)).filter(Boolean);
}

async function sendExpoPushChunk(messages) {
  if (!messages.length) return;
  const res = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(messages),
  });
  const txt = await res.text().catch(() => '');
  if (!res.ok) {
    console.warn('[push] expo api', res.status, txt.slice(0, 400));
    return;
  }
  try {
    const parsed = JSON.parse(txt);
    const data = Array.isArray(parsed?.data) ? parsed.data : [];
    for (let i = 0; i < data.length; i += 1) {
      const ticket = data[i];
      if (ticket?.status === 'error') {
        const msg = ticket.message || ticket.details?.error || 'unknown';
        const to = messages[i]?.to ? String(messages[i].to).slice(0, 48) : '';
        console.warn('[push] expo ticket error', msg, to ? `to=${to}` : '');
      }
    }
  } catch {
    /* non-JSON body */
  }
}

/**
 * Notify members about a new chat row (after it is committed).
 * Skips users already connected to `chat:{chatId}` (active ChatScreen).
 */
async function notifyNewChatMessage(io, chatId, messageId) {
  if (!chatId || !messageId) return;
  const row = await one(`SELECT * FROM messages WHERE id = ? AND chat_id = ?`, [messageId, chatId]);
  if (!row) return;

  const recipientIds = await recipientUserIdsForPush(chatId, row.sender_id, row);
  if (!recipientIds.length) return;

  const inRoom = await userIdsWithSocketInChat(io, chatId);
  const targets = recipientIds.filter((uid) => !inRoom.has(uid));
  if (!targets.length) return;

  const tokenRows = await listPushTokensForUserIds(targets);
  const rowsWithTokens = tokenRows.filter((r) => isExpoPushToken(r.expo_push_token));
  if (!rowsWithTokens.length) return;

  const title = await notificationTitleForChat(chatId);
  const pollQ = await pollQuestionForMessage(messageId);
  const senderRow = await one(`SELECT display_name FROM users WHERE id = ? LIMIT 1`, [row.sender_id]);
  const supportAdminRow =
    typeof row.authored_by_user_id === 'string' && row.authored_by_user_id.trim()
      ? await one(`SELECT display_name FROM users WHERE id = ? LIMIT 1`, [row.authored_by_user_id])
      : null;
  const senderKind = String(row.sender_kind || 'member').toLowerCase();
  const senderName =
    senderKind === 'support'
      ? 'Support'
      : senderRow && typeof senderRow.display_name === 'string' && senderRow.display_name.trim()
      ? senderRow.display_name.trim().slice(0, 64)
      : 'Someone';
  const supportAdminName =
    supportAdminRow && typeof supportAdminRow.display_name === 'string' && supportAdminRow.display_name.trim()
      ? supportAdminRow.display_name.trim().slice(0, 64)
      : null;

  const messages = [];
  for (const tr of rowsWithTokens) {
    const expoToken = String(tr.expo_push_token || '').trim();
    const ownerId = tr.user_id ? String(tr.user_id) : null;
    const plat = String(tr.platform || '').toLowerCase();
    const bodyBase = pollQ ? `Poll: ${pollQ}` : bodyPreviewFromRow(row, { forUserId: ownerId });
    const bodyLine =
      senderKind === 'support' && supportAdminName ? `[${supportAdminName}] ${bodyBase}` : bodyBase;
    const nav = ownerId ? await chatNavHintsForRecipient(chatId, ownerId) : { chatMode: 'circle', targetId: 'main' };
    const msg = {
      to: expoToken,
      sound: 'default',
      title: `${senderName}`,
      subtitle: title,
      body: bodyLine,
      categoryId: 'CHAT_REPLY',
      data: {
        scope: 'chat_message',
        chatId: String(chatId),
        messageId: String(messageId),
        chatMode: nav.chatMode,
        targetId: nav.targetId,
      },
    };
    // Must match `setNotificationChannelAsync('messages', …)` in client `circlePush.ts`.
    if (plat === 'android') {
      msg.channelId = 'messages';
      msg.priority = 'high';
    }
    messages.push(msg);
  }

  const chunk = 90;
  for (let i = 0; i < messages.length; i += chunk) {
    await sendExpoPushChunk(messages.slice(i, i + chunk));
  }
}

module.exports = {
  upsertExpoPushToken,
  removeExpoPushToken,
  listUserPushTokens,
  notifyNewChatMessage,
  sendPrivateCirclePush,
};
