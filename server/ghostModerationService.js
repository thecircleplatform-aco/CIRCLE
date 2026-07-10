const crypto = require('crypto');
const { one, q } = require('./db');
const messageService = require('./messageService');
const moderationService = require('./moderationService');
const { detectProfanity } = require('./profanityFilter');
const aiRouter = require('./aiRouter');
const {
  langForUser,
  buildGhostModerationReplyText,
  ghostTombstoneText,
} = require('./ghostModerationCopy');

const GHOST_USER_ID = 'ghost-agent';
const GHOST_NAME = 'Ghost';

async function ensureGhostInChat(chatId) {
  const existing = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [GHOST_USER_ID]);
  if (!existing) {
    const t = Date.now();
    await q(
      `INSERT INTO users (id, display_name, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      [GHOST_USER_ID, GHOST_NAME, t]
    );
  }
  await messageService.addMember(chatId, GHOST_USER_ID);
}

/** Community chats only — not 1:1 DMs or support desks. */
async function chatAllowsGhostAutoModeration(chatId) {
  const id = String(chatId || '').trim();
  if (!id) return false;
  const dm = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [id]);
  if (dm) return false;
  const support = await one('SELECT chat_id FROM support_threads WHERE chat_id = ? LIMIT 1', [id]);
  if (support) return false;
  return true;
}

function isSkippableSender(senderId) {
  const sid = String(senderId || '').trim();
  return sid === GHOST_USER_ID || sid === 'eddie-agent' || sid === 'circle-system';
}

function isSkippableCommandText(text) {
  return /^\s*\/(?:ghost|ghist|eddie|rivenn)\b/i.test(String(text || ''));
}

/**
 * Scan, tombstone offending message, broadcast deletion, post public Ghost guide reply.
 * @returns {Promise<{ tombstone: object, ghostReply: object } | null>}
 */
async function tryModerateMessage({ io, chatId, messageId, senderUserId }) {
  if (!chatId || !messageId || !senderUserId) return null;
  if (isSkippableSender(senderUserId)) return null;
  if (!(await chatAllowsGhostAutoModeration(chatId))) return null;

  const row = await one('SELECT * FROM messages WHERE id = ? AND chat_id = ? LIMIT 1', [
    messageId,
    chatId,
  ]);
  if (!row || row.deleted_at != null) return null;

  let scanText = '';
  if (row.type === 'text' && typeof row.text === 'string') {
    scanText = row.text;
  } else if (row.type === 'voice' && typeof row.voice_transcript === 'string') {
    scanText = row.voice_transcript;
  } else {
    return null;
  }

  if (isSkippableCommandText(scanText)) return null;

  const hit = await detectProfanity(scanText);
  if (!hit.flagged) return null;

  const viewerLang = await langForUser(senderUserId);
  const { detectTextLang } = require('./ghostModerationCopy');
  const offenseLang = detectTextLang(scanText);

  const tombstone = await messageService.moderateDeleteByGhost({
    chatId,
    messageId,
    viewerUserId: senderUserId,
    reason: 'profanity',
  });

  if (io) {
    io.to(`chat:${chatId}`).emit('message_deleted', { messageId, message: tombstone });
    await messageService.emitReceiveMessageToChatSockets(io, chatId, messageId);
  }

  try {
    await moderationService.createReport({
      reporterUserId: GHOST_USER_ID,
      targetType: 'message',
      targetId: messageId,
      reason: 'ghost_auto_profanity',
      reasonCode: 'profanity',
      details: `Auto-removed in chat ${chatId}. Matched filter.`,
    });
  } catch {
    /* best-effort audit */
  }

  await ensureGhostInChat(chatId);
  const replyTo =
    typeof row.reply_to_message_id === 'string' && row.reply_to_message_id.trim()
      ? row.reply_to_message_id.trim()
      : undefined;

  const ghostReply = await messageService.createMessage({
    chatId,
    senderId: GHOST_USER_ID,
    body: {
      type: 'text',
      text: buildGhostModerationReplyText(viewerLang, offenseLang),
      clientUploadId: `ghost-mod-${crypto.randomUUID()}`,
      ghostPublic: true,
      ...(replyTo
        ? { threadAnchorMessageId: replyTo, replyToMessageId: replyTo }
        : {}),
    },
  });

  if (io && ghostReply?.id) {
    await messageService.emitReceiveMessageToChatSockets(io, chatId, ghostReply.id);
  }

  return { tombstone, ghostReply };
}

function imageUrlFromMessageRow(row) {
  if (!row) return null;
  if (typeof row.media_url === 'string' && row.media_url.trim()) return row.media_url.trim();
  if (typeof row.thumbnail_url === 'string' && row.thumbnail_url.trim()) return row.thumbnail_url.trim();
  try {
    const payload = row.payload_json ? JSON.parse(String(row.payload_json)) : null;
    const album = payload?.imageAlbum;
    if (Array.isArray(album) && typeof album[0] === 'string' && album[0].trim()) {
      return album[0].trim();
    }
  } catch {
    /* ignore */
  }
  return null;
}

/**
 * Scan image messages with local NSFW classifier; tombstone on high-confidence hits.
 * @returns {Promise<{ tombstone: object, ghostReply: object } | null>}
 */
async function tryModerateImageMessage({ io, chatId, messageId, senderUserId }) {
  if (!chatId || !messageId || !senderUserId) return null;
  if (isSkippableSender(senderUserId)) return null;
  if (!(await chatAllowsGhostAutoModeration(chatId))) return null;

  const row = await one('SELECT * FROM messages WHERE id = ? AND chat_id = ? LIMIT 1', [
    messageId,
    chatId,
  ]);
  if (!row || row.deleted_at != null || row.type !== 'image') return null;

  const imageUrl = imageUrlFromMessageRow(row);
  if (!imageUrl) return null;

  const scan = await aiRouter.scanImage({ imageUrl });
  if (scan.action !== 'block') return null;

  const viewerLang = await langForUser(senderUserId);

  const tombstone = await messageService.moderateDeleteByGhost({
    chatId,
    messageId,
    viewerUserId: senderUserId,
    reason: 'image_nsfw',
  });

  if (io) {
    io.to(`chat:${chatId}`).emit('message_deleted', { messageId, message: tombstone });
    await messageService.emitReceiveMessageToChatSockets(io, chatId, messageId);
  }

  try {
    await moderationService.createReport({
      reporterUserId: GHOST_USER_ID,
      targetType: 'message',
      targetId: messageId,
      reason: 'ghost_auto_image_nsfw',
      reasonCode: 'image_nsfw',
      details: `Auto-removed image in chat ${chatId}. NSFW score ${scan.nsfwScore}.`,
    });
  } catch {
    /* best-effort audit */
  }

  await ensureGhostInChat(chatId);
  const replyTo =
    typeof row.reply_to_message_id === 'string' && row.reply_to_message_id.trim()
      ? row.reply_to_message_id.trim()
      : undefined;

  const ghostReply = await messageService.createMessage({
    chatId,
    senderId: GHOST_USER_ID,
    body: {
      type: 'text',
      text: buildGhostModerationReplyText(viewerLang, viewerLang),
      clientUploadId: `ghost-img-mod-${crypto.randomUUID()}`,
      ghostPublic: true,
      ...(replyTo
        ? { threadAnchorMessageId: replyTo, replyToMessageId: replyTo }
        : {}),
    },
  });

  if (io && ghostReply?.id) {
    await messageService.emitReceiveMessageToChatSockets(io, chatId, ghostReply.id);
  }

  return { tombstone, ghostReply };
}

module.exports = {
  GHOST_USER_ID,
  tryModerateMessage,
  tryModerateImageMessage,
  chatAllowsGhostAutoModeration,
  buildGhostModerationReplyText,
  ghostTombstoneText,
  langForUser,
};
