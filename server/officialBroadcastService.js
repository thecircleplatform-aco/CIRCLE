'use strict';

const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const {
  CIRCLE_OFFICIAL_USER_ID,
  CIRCLE_OFFICIAL_DISPLAY,
  ensureOfficialPublisherAccount,
} = require('./officialPublisherService');

const WELCOME_TEXT = `Welcome to Circle Official

This is your home for updates, news, and announcements from the Circle team. Read posts here and tap any announcement to join the conversation in comments.

Powered by ACO Network`;

/** System private circle — one shared announcements feed for all users. */
const OFFICIAL_BROADCAST_PC_ID = 'circle-official-channel';
const OFFICIAL_COMMUNITY_CIRCLE_ID = 'PC000000001';
/** Comment threads on official posts stay open ~2 months from publish date. */
const OFFICIAL_DISCUSSION_TTL_MS = 62 * 24 * 60 * 60 * 1000;

let cachedOfficialChannelChatId = null;

function now() {
  return Date.now();
}

async function ensureSchema() {
  await q(`
    CREATE TABLE IF NOT EXISTS official_broadcast_inboxes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_official_broadcast_inboxes_chat ON official_broadcast_inboxes (chat_id)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS official_broadcast_compose_log (
      id INTEGER PRIMARY KEY,
      chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`
    CREATE TABLE IF NOT EXISTS official_announcement_feedback (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
      rating TEXT NOT NULL,
      feedback_text TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, message_id)
    )
  `);
}

async function getOfficialChannelChatId() {
  if (cachedOfficialChannelChatId) return cachedOfficialChannelChatId;
  const row = await one(
    `SELECT pcc.chat_id
       FROM private_circle_channels pcc
       JOIN private_circles pc ON pc.id = pcc.private_circle_id
      WHERE pc.id = ?
        AND pcc.channel_kind = 'announcements'
      LIMIT 1`,
    [OFFICIAL_BROADCAST_PC_ID]
  );
  if (row?.chat_id) {
    cachedOfficialChannelChatId = String(row.chat_id);
  }
  return cachedOfficialChannelChatId;
}

async function isOfficialBroadcastChannelChat(chatId) {
  const officialChatId = await getOfficialChannelChatId();
  return Boolean(officialChatId && String(chatId) === officialChatId);
}

async function ensureOfficialBroadcastPrivateCircle() {
  await ensureSchema();
  await ensureOfficialPublisherAccount();

  const existingPc = await one(`SELECT id FROM private_circles WHERE id = ? LIMIT 1`, [
    OFFICIAL_BROADCAST_PC_ID,
  ]);
  if (existingPc) {
    const ch = await one(
      `SELECT id, chat_id FROM private_circle_channels
        WHERE private_circle_id = ? AND channel_kind = 'announcements'
        LIMIT 1`,
      [OFFICIAL_BROADCAST_PC_ID]
    );
    if (ch?.chat_id) {
      cachedOfficialChannelChatId = String(ch.chat_id);
      await seedWelcomeMessage(String(ch.chat_id));
      await normalizeOfficialFeedSenders(String(ch.chat_id));
      await backfillOfficialPostDiscussions(String(ch.chat_id));
      return {
        privateCircleId: OFFICIAL_BROADCAST_PC_ID,
        channelId: String(ch.id),
        chatId: String(ch.chat_id),
      };
    }
  }

  const t = now();
  const chatId = `official-channel-${crypto.randomUUID()}`;
  const channelId = crypto.randomUUID();

  if (!existingPc) {
    await q(
      `INSERT INTO private_circles (
          id, community_circle_id, owner_user_id, title, description,
          icon_url, banner_url, group_type, category, primary_language, languages_json,
          visibility, circle_kind, age_restriction, ai_moderation_enabled,
          invite_policy, message_permissions, voice_rooms_enabled,
          member_count, trust_score, spam_score, onboarding_completed, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'official', 'announcements', 'en', '["en"]',
          'private', 'private', 'none', 0, 'admins_only', 'admins_only', 0,
          1, 100, 0, 1, ?, ?)`,
      [
        OFFICIAL_BROADCAST_PC_ID,
        OFFICIAL_COMMUNITY_CIRCLE_ID,
        CIRCLE_OFFICIAL_USER_ID,
        CIRCLE_OFFICIAL_DISPLAY,
        'Official Circle announcements and updates.',
        'mart:circle-official-logo',
        'mart:circle-official-logo',
        t,
        t,
      ]
    );
    await q(
      `INSERT INTO private_circle_members (private_circle_id, user_id, role_key, joined_at)
       VALUES (?, ?, 'owner', ?)`,
      [OFFICIAL_BROADCAST_PC_ID, CIRCLE_OFFICIAL_USER_ID, t]
    );
  }

  await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [
    chatId,
    CIRCLE_OFFICIAL_DISPLAY,
    t,
  ]);
  await messageService.addMember(chatId, CIRCLE_OFFICIAL_USER_ID);
  await q(
    `INSERT INTO private_circle_channels (
        id, private_circle_id, chat_id, channel_kind, title, sort_order,
        is_locked, slow_mode_seconds, posting_permission, created_at
      ) VALUES (?, ?, ?, 'announcements', ?, 10, 1, 0, 'admins_only', ?)`,
    [channelId, OFFICIAL_BROADCAST_PC_ID, chatId, CIRCLE_OFFICIAL_DISPLAY, t]
  );

  cachedOfficialChannelChatId = chatId;
  await seedWelcomeMessage(chatId);
  await normalizeOfficialFeedSenders(chatId);
  await backfillOfficialPostDiscussions(chatId);
  return { privateCircleId: OFFICIAL_BROADCAST_PC_ID, channelId, chatId };
}

async function ensureOfficialBroadcastMember(userId) {
  const uid = String(userId || '').trim();
  if (!uid || uid.length < 8) return null;
  const { chatId, privateCircleId } = await ensureOfficialBroadcastPrivateCircle();
  const existing = await one(
    `SELECT role_key FROM private_circle_members WHERE private_circle_id = ? AND user_id = ? LIMIT 1`,
    [privateCircleId, uid]
  );
  if (!existing) {
    const t = now();
    const role =
      uid === CIRCLE_OFFICIAL_USER_ID
        ? 'owner'
        : (await canComposeBroadcast(uid))
          ? 'admin'
          : 'verified_member';
    await q(
      `INSERT INTO private_circle_members (private_circle_id, user_id, role_key, joined_at)
       VALUES (?, ?, ?, ?)`,
      [privateCircleId, uid, role, t]
    );
    await messageService.addMember(chatId, uid);
    await q('UPDATE private_circles SET member_count = member_count + 1, updated_at = ? WHERE id = ?', [
      t,
      privateCircleId,
    ]);
  }
  return { chatId, privateCircleId };
}

async function openOfficialBroadcastChannel(userId) {
  const uid = String(userId || '').trim();
  if (!uid) {
    const err = new Error('unauthorized');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  await ensureOfficialBroadcastMember(uid);
  const { chatId, privateCircleId } = await ensureOfficialBroadcastPrivateCircle();
  const canPost = await canComposeBroadcast(uid);
  return {
    chatId,
    privateCircleId,
    peerUserId: CIRCLE_OFFICIAL_USER_ID,
    peerDisplayName: CIRCLE_OFFICIAL_DISPLAY,
    title: CIRCLE_OFFICIAL_DISPLAY,
    canPost,
    readOnly: !canPost,
  };
}

function threadAnchorFromBody(body) {
  if (!body || typeof body !== 'object') return '';
  return typeof body.threadAnchorMessageId === 'string' ? body.threadAnchorMessageId.trim() : '';
}

async function resolveBroadcastSenderId(chatId, senderId, body = null) {
  if (!(await isOfficialBroadcastChannelChat(chatId))) return senderId;
  if (threadAnchorFromBody(body)) return senderId;
  if (await canComposeBroadcast(senderId)) return CIRCLE_OFFICIAL_USER_ID;
  return senderId;
}

async function isOfficialComposeLogChat(chatId) {
  return isOfficialBroadcastChannelChat(chatId);
}

async function ensureOfficialComposeLogChat() {
  const { chatId } = await ensureOfficialBroadcastPrivateCircle();
  return chatId;
}

function normalizeBroadcastBody(body) {
  if (!body || typeof body !== 'object') {
    const err = new Error('bad_request');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const type = String(body.type || 'text').trim().toLowerCase();
  const clientUploadId =
    typeof body.clientUploadId === 'string' && body.clientUploadId.length < 128
      ? body.clientUploadId.trim()
      : `official-broadcast-${crypto.randomUUID()}`;

  if (type === 'text') {
    const text = String(body.text || '').trim().slice(0, 4000);
    if (!text) {
      const err = new Error('bad_request');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    return { type: 'text', text, clientUploadId };
  }

  if (type === 'image' || type === 'video') {
    const mediaUrl = String(body.mediaUrl || '').trim();
    if (!mediaUrl) {
      const err = new Error('bad_request');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const caption = String(body.text || body.caption || '').trim().slice(0, 4000);
    return {
      type,
      mediaUrl,
      thumbnailUrl: body.thumbnailUrl != null ? String(body.thumbnailUrl).trim() : null,
      width: body.width != null ? Number(body.width) : null,
      height: body.height != null ? Number(body.height) : null,
      mimeType: body.mimeType != null ? String(body.mimeType).trim() : null,
      durationMs: body.durationMs != null ? Number(body.durationMs) : null,
      text: caption || undefined,
      clientUploadId,
    };
  }

  const err = new Error('bad_request');
  err.code = 'BAD_REQUEST';
  throw err;
}

async function seedWelcomeMessage(chatId) {
  const existing = await one(
    `SELECT id, text, sender_id FROM messages WHERE chat_id = ? ORDER BY created_at ASC LIMIT 1`,
    [chatId]
  );
  if (existing) {
    if (String(existing.sender_id || '').trim() !== CIRCLE_OFFICIAL_USER_ID) {
      await q('UPDATE messages SET sender_id = ? WHERE id = ?', [CIRCLE_OFFICIAL_USER_ID, existing.id]);
    }
    const prev = String(existing.text || '').trim();
    if (
      prev.startsWith('Welcome to Circle!') ||
      prev.startsWith('Welcome to Circle Official')
    ) {
      if (prev !== WELCOME_TEXT) {
        await q('UPDATE messages SET text = ? WHERE id = ?', [WELCOME_TEXT, existing.id]);
      }
    }
    return;
  }
  await messageService.addMember(chatId, CIRCLE_OFFICIAL_USER_ID);
  await messageService.createMessage({
    chatId,
    senderId: CIRCLE_OFFICIAL_USER_ID,
    body: {
      type: 'text',
      text: WELCOME_TEXT,
      clientUploadId: `official-welcome-${crypto.randomUUID()}`,
    },
  });
  const welcome = await one(
    `SELECT id, created_at FROM messages WHERE chat_id = ? ORDER BY created_at ASC LIMIT 1`,
    [chatId]
  );
  if (welcome?.id) {
    await registerOfficialPostDiscussion(chatId, String(welcome.id), Number(welcome.created_at || now()));
  }
}

/** Top-level feed posts must appear from Circle Official (fixes legacy dev rows). */
async function normalizeOfficialFeedSenders(chatId) {
  await q(
    `UPDATE messages SET sender_id = ?
      WHERE chat_id = ?
        AND deleted_at IS NULL
        AND (reply_to_message_id IS NULL OR TRIM(reply_to_message_id) = '')
        AND COALESCE(sender_id, '') <> ?`,
    [CIRCLE_OFFICIAL_USER_ID, chatId, CIRCLE_OFFICIAL_USER_ID]
  );
}

async function isOfficialBroadcastChat(chatId) {
  await ensureSchema();
  const row = await one(
    `SELECT user_id FROM official_broadcast_inboxes WHERE chat_id = ? LIMIT 1`,
    [String(chatId || '')]
  );
  return Boolean(row);
}

async function assertCanCompose(userId) {
  const uid = String(userId || '').trim();
  if (!uid) {
    const err = new Error('unauthorized');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  if (uid !== CIRCLE_OFFICIAL_USER_ID) {
    const err = new Error('forbidden');
    err.code = 'FORBIDDEN';
    throw err;
  }
}

async function canComposeBroadcast(userId) {
  const uid = String(userId || '').trim();
  // Only the Circle Official system account may post top-level announcements.
  return uid === CIRCLE_OFFICIAL_USER_ID;
}

async function ensureOfficialBroadcastInbox(userId) {
  return openOfficialBroadcastChannel(userId);
}

async function assertUserMaySend(chatId, senderId, body = null) {
  if (await isOfficialBroadcastChannelChat(chatId)) {
    if (threadAnchorFromBody(body)) return;
    if (!(await canComposeBroadcast(senderId))) {
      const err = new Error('READ_ONLY_CHAT');
      err.code = 'READ_ONLY_CHAT';
      throw err;
    }
    return;
  }
  if (await isOfficialBroadcastChat(chatId)) {
    if (!(await canComposeBroadcast(senderId))) {
      const err = new Error('READ_ONLY_CHAT');
      err.code = 'READ_ONLY_CHAT';
      throw err;
    }
  }
}

async function broadcastMessage({ senderId, body }) {
  await assertCanCompose(senderId);
  await ensureOfficialPublisherAccount();
  const messageBody = normalizeBroadcastBody(body);
  const { chatId } = await ensureOfficialBroadcastPrivateCircle();
  const logged = await messageService.createMessage({
    chatId,
    senderId,
    body: messageBody,
  });
  if (logged?.id) {
    await registerOfficialPostDiscussion(chatId, String(logged.id), Number(logged.sentAt || now()));
  }
  return { ok: true, sent: 1, totalTargets: 1, message: logged };
}

async function registerOfficialPostDiscussion(chatId, messageId, publishedAt) {
  const rid = String(messageId || '').trim().slice(0, 64);
  if (!rid || !(await isOfficialBroadcastChannelChat(chatId))) return;
  const published = Number(publishedAt || now());
  const endsAt = published + OFFICIAL_DISCUSSION_TTL_MS;
  const existing = await one(
    `SELECT id FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? LIMIT 1`,
    [chatId, rid]
  );
  if (existing) {
    await q(
      `UPDATE chat_discussion_sessions
          SET opened_at = ?, ends_at = ?, closed_at = NULL, closed_by_user_id = NULL, requester_user_id = ?
        WHERE id = ?`,
      [published, endsAt, CIRCLE_OFFICIAL_USER_ID, existing.id]
    );
    return;
  }
  await q(
    `INSERT INTO chat_discussion_sessions (id, chat_id, root_message_id, requester_user_id, opened_at, ends_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [crypto.randomUUID(), chatId, rid, CIRCLE_OFFICIAL_USER_ID, published, endsAt]
  );
}

async function backfillOfficialPostDiscussions(chatId) {
  const rows = await many(
    `SELECT id, created_at FROM messages
      WHERE chat_id = ? AND sender_id = ? AND reply_to_message_id IS NULL AND deleted_at IS NULL
      ORDER BY created_at ASC`,
    [chatId, CIRCLE_OFFICIAL_USER_ID]
  );
  for (const row of rows) {
    await registerOfficialPostDiscussion(chatId, String(row.id), Number(row.created_at || now()));
  }
}

async function purgeOfficialDiscussionReplies(chatId, rootMessageId) {
  const rid = String(rootMessageId || '').trim().slice(0, 64);
  if (!rid) return;
  await q(`DELETE FROM messages WHERE chat_id = ? AND reply_to_message_id = ?`, [chatId, rid]);
}

async function ensureOfficialDiscussionSession(chatId, rootMessageId) {
  if (!(await isOfficialBroadcastChannelChat(chatId))) return null;
  const rid = String(rootMessageId || '').trim().slice(0, 64);
  if (!rid) return null;
  const parent = await one(
    `SELECT id, created_at, sender_id FROM messages WHERE id = ? AND chat_id = ? LIMIT 1`,
    [rid, chatId]
  );
  if (!parent || String(parent.sender_id) !== CIRCLE_OFFICIAL_USER_ID) return null;
  const published = Number(parent.created_at || now());
  const endsAt = published + OFFICIAL_DISCUSSION_TTL_MS;
  await registerOfficialPostDiscussion(chatId, rid, published);
  const expired = now() > endsAt;
  if (expired) {
    await purgeOfficialDiscussionReplies(chatId, rid);
    await q(
      `UPDATE chat_discussion_sessions SET closed_at = ?, closed_by_user_id = NULL WHERE chat_id = ? AND root_message_id = ? AND closed_at IS NULL`,
      [endsAt, chatId, rid]
    );
  }
  return {
    hasSession: true,
    active: !expired,
    canClose: false,
    endsAt,
    closed: expired,
    requesterUserId: CIRCLE_OFFICIAL_USER_ID,
  };
}

async function getOfficialDiscussionSession(chatId, rootMessageId, viewerUserId) {
  const uid = String(viewerUserId || '').trim();
  if (!uid) return null;
  const member = await one(`SELECT user_id FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1`, [
    chatId,
    uid,
  ]);
  if (!member) return null;
  const meta = await ensureOfficialDiscussionSession(chatId, rootMessageId);
  if (!meta) {
    return {
      hasSession: false,
      active: false,
      canClose: false,
      endsAt: null,
      closed: false,
      requesterUserId: '',
    };
  }
  return meta;
}

async function assertOfficialDiscussionMayPost(chatId, rootMessageId) {
  const meta = await ensureOfficialDiscussionSession(chatId, rootMessageId);
  if (!meta) return;
  if (!meta.active) {
    const err = new Error('DISCUSSION_CLOSED');
    err.code = 'DISCUSSION_CLOSED';
    throw err;
  }
}

async function upsertAnnouncementFeedback(userId, messageId, rating, feedbackText) {
  const uid = String(userId || '').trim();
  const mid = String(messageId || '').trim().slice(0, 64);
  const rate = String(rating || '').trim().toLowerCase();
  if (!uid || !mid || (rate !== 'useful' && rate !== 'useless')) {
    const err = new Error('bad_request');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const msg = await one(`SELECT chat_id FROM messages WHERE id = ? LIMIT 1`, [mid]);
  if (!msg || !(await isOfficialBroadcastChannelChat(String(msg.chat_id)))) {
    const err = new Error('not_found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const text =
    typeof feedbackText === 'string' ? feedbackText.trim().slice(0, 2000) : '';
  const t = now();
  const existing = await one(
    `SELECT user_id FROM official_announcement_feedback WHERE user_id = ? AND message_id = ? LIMIT 1`,
    [uid, mid]
  );
  if (existing) {
    await q(
      `UPDATE official_announcement_feedback SET rating = ?, feedback_text = ?, updated_at = ? WHERE user_id = ? AND message_id = ?`,
      [rate, text || null, t, uid, mid]
    );
  } else {
    await q(
      `INSERT INTO official_announcement_feedback (user_id, message_id, rating, feedback_text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [uid, mid, rate, text || null, t, t]
    );
  }
  return { ok: true, rating: rate, feedbackText: text || null };
}

async function getAnnouncementFeedback(userId, messageId) {
  const uid = String(userId || '').trim();
  const mid = String(messageId || '').trim().slice(0, 64);
  if (!uid || !mid) return { rating: null, feedbackText: null };
  const row = await one(
    `SELECT rating, feedback_text FROM official_announcement_feedback WHERE user_id = ? AND message_id = ? LIMIT 1`,
    [uid, mid]
  );
  if (!row) return { rating: null, feedbackText: null };
  return {
    rating: String(row.rating || '').trim() || null,
    feedbackText: row.feedback_text != null ? String(row.feedback_text) : null,
  };
}

async function assertOfficialTopLevelPost(chatId, messageId) {
  const mid = String(messageId || '').trim().slice(0, 64);
  if (!mid || !(await isOfficialBroadcastChannelChat(chatId))) {
    const err = new Error('not_found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const row = await one(
    `SELECT id, type, sender_id, chat_id, reply_to_message_id, deleted_at
       FROM messages
      WHERE id = ? AND chat_id = ?
      LIMIT 1`,
    [mid, chatId]
  );
  if (
    !row ||
    String(row.sender_id) !== CIRCLE_OFFICIAL_USER_ID ||
    row.reply_to_message_id != null
  ) {
    const err = new Error('not_found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  return row;
}

async function hardDeleteOfficialAnnouncement(userId, messageId) {
  await assertCanCompose(userId);
  const { chatId } = await ensureOfficialBroadcastPrivateCircle();
  const row = await assertOfficialTopLevelPost(chatId, messageId);
  const mid = String(row.id);
  await purgeOfficialDiscussionReplies(chatId, mid);
  await q(`DELETE FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ?`, [
    chatId,
    mid,
  ]);
  await q(`DELETE FROM official_announcement_feedback WHERE message_id = ?`, [mid]);
  await q(`DELETE FROM messages WHERE chat_id = ? AND reply_to_message_id = ?`, [chatId, mid]);
  await q(`DELETE FROM messages WHERE id = ?`, [mid]);
  return { ok: true, chatId, messageId: mid };
}

async function editOfficialAnnouncementText(userId, messageId, text) {
  await assertCanCompose(userId);
  const { chatId } = await ensureOfficialBroadcastPrivateCircle();
  const row = await assertOfficialTopLevelPost(chatId, messageId);
  if (String(row.type || 'text').toLowerCase() !== 'text') {
    const err = new Error('edit_unsupported');
    err.code = 'EDIT_UNSUPPORTED';
    throw err;
  }
  const nextText = String(text || '').trim().slice(0, 4000);
  if (!nextText) {
    const err = new Error('bad_request');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await q(`UPDATE messages SET text = ?, edited_at = NULL WHERE id = ? AND chat_id = ?`, [
    nextText,
    messageId,
    chatId,
  ]);
  const updated = await one(`SELECT * FROM messages WHERE id = ? LIMIT 1`, [messageId]);
  const payload = await messageService.rowToPayload(updated, false, userId);
  if (payload && typeof payload === 'object' && 'editedAt' in payload) {
    delete payload.editedAt;
  }
  return { ok: true, chatId, message: payload };
}

function officialListRowFromChannel(channel, lastActivityAt, lastMessageText, unreadCount, readOnly) {
  return {
    chatId: channel.chatId,
    privateCircleId: channel.privateCircleId,
    peerUserId: CIRCLE_OFFICIAL_USER_ID,
    peerDisplayName: CIRCLE_OFFICIAL_DISPLAY,
    peerAvatarUrl: 'mart:circle-official-logo',
    peerGender: 'other',
    peerCircleId: null,
    lastActivityAt: Number(lastActivityAt || 0),
    lastMessageText: String(lastMessageText || ''),
    unreadCount: Number(unreadCount || 0),
    isOfficialBroadcast: true,
    readOnly: Boolean(readOnly),
    canPost: !readOnly,
  };
}

async function getOfficialBroadcastListRow(userId) {
  const channel = await openOfficialBroadcastChannel(userId);
  const lastMsg = await one(
    `SELECT COALESCE(text, '') AS text, created_at
       FROM messages
      WHERE chat_id = ? AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1`,
    [channel.chatId]
  );
  const unreadRow = await one(
    `SELECT COUNT(*)::bigint AS unread_count
       FROM messages mu
      WHERE mu.chat_id = ?
        AND mu.deleted_at IS NULL
        AND mu.sender_id <> ?
        AND mu.created_at > COALESCE(
          (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
             FROM chat_members cm
            WHERE cm.chat_id = ? AND cm.user_id = ?
            LIMIT 1),
          0
        )`,
    [channel.chatId, userId, channel.chatId, userId]
  );
  return officialListRowFromChannel(
    channel,
    lastMsg?.created_at ?? now(),
    lastMsg?.text ?? '',
    unreadRow?.unread_count ?? 0,
    channel.readOnly
  );
}

module.exports = {
  CIRCLE_OFFICIAL_USER_ID,
  OFFICIAL_BROADCAST_PC_ID,
  OFFICIAL_DISCUSSION_TTL_MS,
  WELCOME_TEXT,
  ensureSchema,
  ensureOfficialBroadcastInbox,
  ensureOfficialBroadcastPrivateCircle,
  ensureOfficialBroadcastMember,
  openOfficialBroadcastChannel,
  ensureOfficialComposeLogChat,
  isOfficialBroadcastChat,
  isOfficialBroadcastChannelChat,
  isOfficialComposeLogChat,
  assertUserMaySend,
  resolveBroadcastSenderId,
  canComposeBroadcast,
  broadcastMessage,
  getOfficialBroadcastListRow,
  registerOfficialPostDiscussion,
  getOfficialDiscussionSession,
  assertOfficialDiscussionMayPost,
  upsertAnnouncementFeedback,
  getAnnouncementFeedback,
  hardDeleteOfficialAnnouncement,
  editOfficialAnnouncementText,
};
