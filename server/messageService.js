const crypto = require('crypto');
const { one, many, q } = require('./db');
const r2 = require('./r2Presign');
const dmPrefsService = require('./dmPrefsService');

const DEFAULT_CHAT_ID = 'circle-main';

function voiceTx() {
  return require('./voiceTranscriptionService');
}
const GHOST_AGENT_ID = 'ghost-agent';
const EDDIE_AGENT_ID = 'eddie-agent';
/** Stable sender for DM system lines (call history, etc.); not a chat member, rows use `sender_kind = system`. */
const CIRCLE_SYSTEM_USER_ID = 'circle-system';

const GHOST_MASK_PLACEHOLDER =
  'This Ghost Security reply is only fully visible to the member who used /ghost here. They can reveal it to everyone using the eye toggle on their view of this message.';

const EDDIE_MASK_PLACEHOLDER =
  'This Rivenn reply is only fully visible to the member who used /Rivenn here. They can reveal it to everyone using the eye toggle on their view of this message.';

const USER_GHOST_CMD_PLACEHOLDER =
  '/ghost · only you see the full command. Tap the eye next to your message to show it to everyone in this chat.';

const USER_EDDIE_CMD_PLACEHOLDER =
  '/Rivenn · only you see the full command. Tap the eye next to your message to show it to everyone in this chat.';

/** User-typed /ghost, /ghist, /Rivenn, or legacy /eddie — stored with ghost_requester_id = sender for private visibility. */
function isUserAgentSlashCommandText(text) {
  return /^\s*\/(?:ghost|ghist|eddie|rivenn)\b/i.test(String(text || ''));
}

function isUserAgentPrivateCommandRow(r) {
  const sid = String(r.sender_id || '');
  const gr =
    typeof r.ghost_requester_id === 'string' && r.ghost_requester_id.trim().length >= 8
      ? r.ghost_requester_id.trim()
      : '';
  return Boolean(sid && gr && sid === gr && isUserAgentSlashCommandText(typeof r.text === 'string' ? r.text : ''));
}

/**
 * Whether this chat member may list or receive realtime updates for this row.
 * Private /ghost | /eddie commands and agent replies are omitted entirely for everyone else (no placeholders).
 */
function viewerMaySeeMessageRow(row, viewerUserId) {
  if (!row) return false;
  const ghostPub = Number(row.ghost_public || 0) === 1;
  const viewer =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;

  if (isUserAgentPrivateCommandRow(row)) {
    if (ghostPub) return true;
    return Boolean(viewer && viewer === String(row.sender_id || ''));
  }

  const ghostReq =
    typeof row.ghost_requester_id === 'string' && row.ghost_requester_id.trim().length >= 8
      ? row.ghost_requester_id.trim()
      : null;
  const isAgentBot = row.sender_id === GHOST_AGENT_ID || row.sender_id === EDDIE_AGENT_ID;
  if (isAgentBot && ghostReq && !ghostPub) {
    return Boolean(viewer && viewer === ghostReq);
  }

  return true;
}

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

/** Normalize pg row numeric fields that may arrive as strings */
function nRow(row) {
  if (!row) return row;
  const o = { ...row };
  const num = (k) => {
    if (o[k] != null && o[k] !== '') o[k] = Number(o[k]);
    else if (o[k] === '') o[k] = null;
  };
  num('created_at');
  num('deleted_at');
  num('duration_ms');
  num('width');
  num('height');
  num('joined_at');
  num('is_verified');
  num('email_verify_expires');
  num('no_forward');
  num('ghost_public');
  num('view_count');
  return o;
}

const MIN_DEVICE_FINGERPRINT_LEN = 32;

function normalizeDeviceFingerprint(raw) {
  const fp = typeof raw === 'string' ? raw.trim().slice(0, 256) : '';
  if (!fp || fp.length < MIN_DEVICE_FINGERPRINT_LEN) {
    const e = new Error('BAD_DEVICE_FINGERPRINT');
    e.code = 'BAD_DEVICE_FINGERPRINT';
    throw e;
  }
  return fp;
}

function isAgentChannelSender(senderId) {
  return senderId === GHOST_AGENT_ID || senderId === EDDIE_AGENT_ID;
}

async function ensureDefaultChat() {
  const row = await one('SELECT id FROM chats WHERE id = ?', [DEFAULT_CHAT_ID]);
  if (!row) {
    const t = now();
    await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [
      DEFAULT_CHAT_ID,
      'Circle',
      t,
    ]);
  }
  return DEFAULT_CHAT_ID;
}

async function upsertUser({ userId, displayName }) {
  const id = typeof userId === 'string' && userId.length >= 8 ? userId : newId();
  const name =
    typeof displayName === 'string' && displayName.trim().slice(0, 64)
      ? displayName.trim().slice(0, 64)
      : 'Circle user';
  const t = now();
  await q(
    `INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name`,
    [id, name, t]
  );
  return { userId: id, displayName: name };
}

async function addMember(chatId, userId) {
  const t = now();
  await q(
    `INSERT INTO chat_members (chat_id, user_id, joined_at, last_read_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (chat_id, user_id) DO NOTHING`,
    [chatId, userId, t, t]
  );
}

/** Moves read cursor to "now" for this user in this chat (clears unread for others' messages before now). */
async function markChatRead(userId, chatId) {
  const t = now();
  const r = await q(
    `UPDATE chat_members SET last_read_at = ? WHERE chat_id = ? AND user_id = ?`,
    [t, chatId, userId]
  );
  return { ok: r.rowCount > 0, readAt: t };
}

/** In a 1:1 private chat, the other member's `last_read_at` (for DM read receipts on your outgoing messages). */
async function getDmPeerLastReadAt(viewerUserId, chatId) {
  if (typeof viewerUserId !== 'string' || viewerUserId.length < 8) return null;
  if (typeof chatId !== 'string' || !chatId) return null;
  const pc = await one('SELECT user1_id, user2_id FROM private_chats WHERE chat_id = ?', [chatId]);
  if (!pc) return null;
  const u1 = String(pc.user1_id || '');
  const u2 = String(pc.user2_id || '');
  const peer = u1 === viewerUserId ? u2 : u2 === viewerUserId ? u1 : null;
  if (!peer) return null;
  const row = await one('SELECT last_read_at FROM chat_members WHERE chat_id = ? AND user_id = ?', [
    chatId,
    peer,
  ]);
  if (!row) return 0;
  return Number(row.last_read_at) || 0;
}

/** For 1:1 DMs only — rejects when either party has blocked the other. */
async function assertPrivateDmNotBlocked(senderId, chatId) {
  const pc = await one('SELECT user1_id, user2_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  if (!pc) return;
  const u1 = String(pc.user1_id || '');
  const u2 = String(pc.user2_id || '');
  const peer = u1 === senderId ? u2 : u2 === senderId ? u1 : null;
  if (!peer) return;
  const blk = await one(
    `SELECT 1 FROM blocked_users
      WHERE (blocker_user_id = ? AND blocked_user_id = ?)
         OR (blocker_user_id = ? AND blocked_user_id = ?)
      LIMIT 1`,
    [senderId, peer, peer, senderId]
  );
  if (blk) {
    const err = new Error('BLOCKED');
    err.code = 'BLOCKED';
    throw err;
  }
}

async function isMember(userId, chatId) {
  const row = await one(
    'SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1',
    [chatId, userId]
  );
  return Boolean(row);
}

async function bootstrapSession({ userId, displayName }) {
  const chatId = await ensureDefaultChat();
  const user = await upsertUser({ userId, displayName });
  await addMember(chatId, user.userId);
  return { userId: user.userId, displayName: user.displayName, chatId };
}

const MAX_INLINE_AUDIO = 1_200_000;

async function senderBadgeLabelForChat(chatId, senderId) {
  if (!chatId || !senderId) return null;
  const circleRow = await one(`SELECT c.id FROM circles c WHERE c.chat_id = ? LIMIT 1`, [chatId]);
  if (!circleRow) return null;
  const binding = await one(
    `SELECT badge_label FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ? LIMIT 1`,
    [String(circleRow.id), senderId]
  );
  const label = binding?.badge_label ? String(binding.badge_label).trim() : '';
  return label || null;
}

async function senderProfileForUser(userId) {
  if (!userId || typeof userId !== 'string') return undefined;
  const row = await one('SELECT display_name, avatar_url FROM users WHERE id = ?', [userId]);
  const n = row && typeof row.display_name === 'string' ? row.display_name.trim() : '';
  const avatarUrl = row && typeof row.avatar_url === 'string' ? row.avatar_url.trim() : '';
  return {
    senderDisplayName: n ? n.slice(0, 64) : undefined,
    senderAvatarUrl: avatarUrl || undefined,
  };
}

async function supportThreadInfo(chatId) {
  if (!chatId || typeof chatId !== 'string') return null;
  const row = await one('SELECT chat_id, user_id FROM support_threads WHERE chat_id = ? LIMIT 1', [chatId]);
  if (!row) return null;
  return { chatId: String(row.chat_id), targetUserId: String(row.user_id) };
}

async function isAdminUser(userId) {
  if (!userId || typeof userId !== 'string') return false;
  const row = await one(
    `SELECT 1 AS ok FROM user_roles WHERE user_id = ? AND role IN ('admin', 'superadmin') LIMIT 1`,
    [userId]
  );
  return Boolean(row);
}

function formatVoiceDurationMs(durationMs) {
  const sec = Math.max(0, Math.round((durationMs || 0) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function parseStoredImageAlbum(text) {
  if (typeof text !== 'string' || !text.trim().startsWith('{')) return null;
  try {
    const j = JSON.parse(text);
    if (!j || !Array.isArray(j.imageAlbum)) return null;
    const urls = j.imageAlbum.filter((u) => typeof u === 'string' && u.trim());
    return urls.length >= 2 ? urls : null;
  } catch (_) {
    return null;
  }
}

function parseImageStickerMeta(text) {
  if (typeof text !== 'string' || !text.trim().startsWith('{')) return false;
  try {
    const j = JSON.parse(text);
    return j && j.sticker === true;
  } catch (_) {
    return false;
  }
}

function parseImageCaption(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  if (!text.trim().startsWith('{')) return text.trim().slice(0, 4000);
  try {
    const j = JSON.parse(text);
    if (j && typeof j.caption === 'string' && j.caption.trim()) {
      return j.caption.trim().slice(0, 4000);
    }
  } catch (_) {
    /* ignore */
  }
  return null;
}

function buildImageTextForRow({ album, stickerBit, caption }) {
  const cap = typeof caption === 'string' ? caption.trim().slice(0, 4000) : '';
  if (album) {
    return JSON.stringify(cap ? { imageAlbum: album, caption: cap } : { imageAlbum: album });
  }
  if (stickerBit) {
    return JSON.stringify(cap ? { sticker: true, caption: cap } : { sticker: true });
  }
  if (cap) return JSON.stringify({ caption: cap });
  return null;
}

async function buildReplySnapshotFromRow(row) {
  const r = nRow(row);
  const messageId = r.id;
  const senderId = typeof r.sender_id === 'string' ? r.sender_id : undefined;
  const senderProfile = await senderProfileForUser(senderId);
  const namePart =
    senderProfile?.senderDisplayName && senderProfile.senderDisplayName.length > 0
      ? { senderDisplayName: senderProfile.senderDisplayName }
      : {};
  if (r.type === 'text') {
    let text = typeof r.text === 'string' ? r.text.replace(/\s+/g, ' ').trim() : '';
    if (text.length > 180) text = `${text.slice(0, 179)}…`;
    return {
      messageId,
      senderId,
      kind: 'text',
      previewText: text || 'Message',
      ...namePart,
    };
  }
  if (r.type === 'image') {
    const album = parseStoredImageAlbum(r.text);
    const isSticker = !album && parseImageStickerMeta(r.text);
    const caption = parseImageCaption(r.text);
    const thumb = r.thumbnail_url || (album && album[0]) || r.media_url;
    return {
      messageId,
      senderId,
      kind: 'image',
      previewText: isSticker ? 'Sticker' : caption || 'Photo',
      ...namePart,
      ...(thumb ? { previewImageUri: thumb } : {}),
    };
  }
  if (r.type === 'voice') {
    return {
      messageId,
      senderId,
      kind: 'voice',
      previewText: 'Voice message',
      voiceDurationLabel: formatVoiceDurationMs(r.duration_ms),
      ...namePart,
    };
  }
  if (r.type === 'video') {
    const caption = typeof r.text === 'string' ? r.text.trim() : '';
    return {
      messageId,
      senderId,
      kind: 'video',
      previewText: caption || 'Video',
      videoDurationLabel: formatVoiceDurationMs(r.duration_ms),
      ...namePart,
    };
  }
  if (r.type === 'location') {
    return {
      messageId,
      senderId,
      kind: 'location',
      previewText: 'Location',
      ...namePart,
    };
  }
  if (r.type === 'document') {
    const name = typeof r.text === 'string' ? r.text.trim().slice(0, 80) : 'File';
    return {
      messageId,
      senderId,
      kind: 'document',
      previewText: name || 'File',
      ...namePart,
    };
  }
  return {
    messageId,
    senderId,
    kind: 'text',
    previewText: 'Message',
    ...namePart,
  };
}

async function resolveReplyForInsert(chatId, threadAnchorRaw, quoteMessageIdRaw) {
  const anchor =
    typeof threadAnchorRaw === 'string' ? threadAnchorRaw.trim().slice(0, 64) : '';
  const quoteId =
    typeof quoteMessageIdRaw === 'string' ? quoteMessageIdRaw.trim().slice(0, 64) : '';

  /** Main-chat swipe reply: quote preview only — not a thread child in the circle timeline. */
  if (!anchor && quoteId) {
    const quoteRow = nRow(
      await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [quoteId, chatId])
    );
    if (quoteRow) {
      return {
        reply_to_message_id: null,
        reply_to_snapshot: JSON.stringify(await buildReplySnapshotFromRow(quoteRow)),
      };
    }
    return { reply_to_message_id: null, reply_to_snapshot: null };
  }

  if (!anchor) {
    return { reply_to_message_id: null, reply_to_snapshot: null };
  }
  if (quoteId && quoteId !== anchor) {
    const quoteRow = nRow(
      await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [quoteId, chatId])
    );
    if (quoteRow) {
      return {
        reply_to_message_id: anchor,
        reply_to_snapshot: JSON.stringify(await buildReplySnapshotFromRow(quoteRow)),
      };
    }
  }
  const parent = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [anchor, chatId])
  );
  if (!parent) {
    return {
      reply_to_message_id: anchor,
      reply_to_snapshot: JSON.stringify({
        messageId: anchor,
        kind: 'text',
        previewText: 'Original message unavailable',
      }),
    };
  }
  return {
    reply_to_message_id: anchor,
    reply_to_snapshot: JSON.stringify(await buildReplySnapshotFromRow(parent)),
  };
}

function parseReplyFields(row) {
  const r = nRow(row);
  const out = {};
  if (typeof r.reply_to_message_id === 'string' && r.reply_to_message_id.trim()) {
    out.threadParentMessageId = r.reply_to_message_id.trim();
  }
  if (!r.reply_to_snapshot) return out;
  try {
    const o = JSON.parse(r.reply_to_snapshot);
    if (o && typeof o.messageId === 'string') out.replyTo = o;
  } catch (_) {
    /* ignore */
  }
  return out;
}

/**
 * Quoted reply snapshots are stored with the parent's full text. For /ghost and /eddie user commands,
 * only the requester (or everyone after they toggle public on the parent) may see the real preview.
 */
async function applyReplySnapshotPrivacy(payload, viewerUserId) {
  if (!payload || !payload.replyTo || typeof payload.replyTo.messageId !== 'string') {
    return payload;
  }
  const parent = nRow(await one('SELECT * FROM messages WHERE id = ? LIMIT 1', [payload.replyTo.messageId]));
  if (!parent || !isUserAgentPrivateCommandRow(parent)) {
    return payload;
  }
  const gr = typeof parent.ghost_requester_id === 'string' ? parent.ghost_requester_id.trim() : '';
  const pub = Number(parent.ghost_public || 0) === 1;
  const viewer = typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
  if (pub || (viewer && gr && viewer === gr)) {
    return payload;
  }
  const raw = typeof parent.text === 'string' ? parent.text : '';
  const safePreview = /^\s*\/(?:eddie|rivenn)\b/i.test(raw)
    ? '/Rivenn · visible only to the person who sent it'
    : '/ghost · visible only to the person who sent it';
  return {
    ...payload,
    replyTo: {
      ...payload.replyTo,
      previewText: safePreview,
    },
  };
}

const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;
const MESSAGE_RETENTION_MS = 60 * 24 * 60 * 60 * 1000;
/** Sender can recall (undo) their own delete within this window. */
const RECALL_WINDOW_MS = 5 * 60 * 1000;

function parseRecallPayload(r) {
  const raw = r.recall_payload;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function isGhostModeratedRow(r) {
  const modBy = String(r.moderated_by || '').trim();
  const modKind = String(r.moderation_kind || '').trim();
  return modBy === GHOST_AGENT_ID && modKind.length > 0;
}

function isAdminModeratedRow(r) {
  const modBy = String(r.moderated_by || '').trim();
  const modKind = String(r.moderation_kind || '').trim();
  if (!modBy || !modKind) return false;
  if (modBy === GHOST_AGENT_ID) return false;
  if (modBy === String(r.sender_id || '').trim()) return false;
  return true;
}

async function tombstonePayload(row, viewerUserId = null) {
  const r = nRow(row);
  const replyPart = parseReplyFields(r);
  const senderKind = String(r.sender_kind || 'member').toLowerCase();
  const senderProfile =
    senderKind === 'support'
      ? { senderDisplayName: 'Support', senderAvatarUrl: undefined }
      : await senderProfileForUser(r.sender_id);
  const ghostMod = isGhostModeratedRow(r);
  const adminMod = isAdminModeratedRow(r);
  let tombstoneText = 'This message was deleted';
  if (ghostMod) {
    try {
      const ghostCopy = require('./ghostModerationCopy');
      const lang = await ghostCopy.langForUser(viewerUserId);
      tombstoneText = ghostCopy.ghostTombstoneText(lang);
    } catch {
      tombstoneText = 'Ghost deleted this message';
    }
  } else if (adminMod) {
    tombstoneText = 'Admin deleted this message';
  }
  /** Sender-only recall window: within 5 min of a self-delete the sender can restore or edit. */
  const deletedAtMs = Number(r.deleted_at || 0);
  const recallSnapshot = !ghostMod && !adminMod ? parseRecallPayload(r) : null;
  const viewerIsSender =
    typeof viewerUserId === 'string' &&
    viewerUserId.trim() &&
    viewerUserId.trim() === String(r.sender_id || '').trim();
  const recallableUntil = deletedAtMs > 0 ? deletedAtMs + RECALL_WINDOW_MS : 0;
  const canRecall =
    viewerIsSender && recallSnapshot != null && recallableUntil > now();
  const base = {
    id: r.id,
    sentAt: r.created_at,
    senderId: r.sender_id,
    status: r.status,
    kind: 'deleted',
    text: tombstoneText,
    deletedForEveryone: true,
    ...(deletedAtMs > 0 ? { deletedAt: deletedAtMs } : {}),
    ...(canRecall
      ? {
          canRecall: true,
          recallableUntil,
          ...(typeof recallSnapshot.text === 'string' && recallSnapshot.type === 'text'
            ? { recallText: recallSnapshot.text }
            : {}),
        }
      : {}),
    ...(r.client_upload_id ? { clientUploadId: r.client_upload_id } : {}),
    ...(ghostMod ? { ghostModerated: true, moderationWarning: true } : {}),
    ...(adminMod ? { adminModerated: true } : {}),
    ...(senderKind === 'support' ? { senderKind: 'support' } : {}),
    ...(senderProfile?.senderDisplayName ? { senderDisplayName: senderProfile.senderDisplayName } : {}),
    ...(senderProfile?.senderAvatarUrl ? { senderAvatarUrl: senderProfile.senderAvatarUrl } : {}),
    ...replyPart,
  };
  return await applyReplySnapshotPrivacy(base, viewerUserId);
}

/** Ghost auto-moderation: tombstone without 24h sender limit. */
async function moderateDeleteByGhost({ chatId, messageId, viewerUserId = null, reason = 'profanity' }) {
  const row = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId])
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (row.deleted_at != null && row.deleted_at > 0) {
    const overlay0 = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(row, overlay0, viewerUserId);
  }
  const deletedAt = now();
  const modKind = String(reason || 'profanity').trim().slice(0, 48) || 'profanity';
  await q(
    `UPDATE messages SET
      deleted_at = ?,
      moderated_by = ?,
      moderation_kind = ?,
      text = NULL,
      media_url = NULL,
      thumbnail_url = NULL,
      inline_audio_base64 = NULL,
      voice_transcript = NULL,
      duration_ms = NULL,
      mime_type = NULL,
      width = NULL,
      height = NULL
    WHERE id = ? AND chat_id = ?`,
    [deletedAt, GHOST_AGENT_ID, modKind, messageId, chatId]
  );
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay1 = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay1, viewerUserId);
}

/**
 * @param {boolean} [overlayNoForward] When true, client treats message as non-copyable / protected (DM sharing lock).
 * @param {string|null} [viewerUserId] Current member; used to mask Ghost replies for non-requesters until revealed.
 */
async function rowToPayload(row, overlayNoForward = false, viewerUserId = null, chatContext = null) {
  const r = nRow(row);
  if (r.deleted_at != null && r.deleted_at > 0) {
    return tombstonePayload(r, viewerUserId);
  }
  const replyPart = parseReplyFields(r);
  const senderKind = String(r.sender_kind || 'member').toLowerCase();
  const senderProfile =
    senderKind === 'system'
      ? { senderDisplayName: 'Circle', senderAvatarUrl: undefined }
      : senderKind === 'support'
        ? { senderDisplayName: 'Support', senderAvatarUrl: undefined }
        : await senderProfileForUser(r.sender_id);
  const supportAdminProfile =
    senderKind === 'support' && typeof r.authored_by_user_id === 'string' && r.authored_by_user_id.trim()
      ? await senderProfileForUser(r.authored_by_user_id)
      : null;
  const viewerIsAdmin =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8
      ? await isAdminUser(viewerUserId.trim())
      : false;
  const senderBadgeLabel =
    senderKind === 'member' && r.sender_id
      ? await senderBadgeLabelForChat(r.chat_id, r.sender_id)
      : null;
  const showNoForward = Boolean(overlayNoForward) || Number(r.no_forward || 0) === 1;
  const base = {
    id: r.id,
    sentAt: r.created_at,
    senderId: r.sender_id,
    status: r.status,
    ...(Number(r.edited_at || 0) > 0 ? { editedAt: Number(r.edited_at) } : {}),
    ...(senderProfile?.senderDisplayName ? { senderDisplayName: senderProfile.senderDisplayName } : {}),
    ...(senderProfile?.senderAvatarUrl ? { senderAvatarUrl: senderProfile.senderAvatarUrl } : {}),
    ...(senderBadgeLabel ? { senderBadgeLabel } : {}),
    ...(senderKind === 'support' ? { senderKind: 'support' } : {}),
    ...(senderKind === 'system' ? { senderKind: 'system' } : {}),
    ...(viewerIsAdmin && supportAdminProfile?.senderDisplayName
      ? { supportAdminDisplayName: supportAdminProfile.senderDisplayName }
      : {}),
    ...(showNoForward ? { noForward: true } : {}),
    ...replyPart,
  };
  let isPrivateDm = chatContext && typeof chatContext.isPrivateDm === 'boolean' ? chatContext.isPrivateDm : null;
  if (isPrivateDm == null) {
    const dmRow = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [r.chat_id]);
    isPrivateDm = Boolean(dmRow);
  }
  if (
    isAgentChannelSender(r.sender_id) ||
    (!isPrivateDm &&
      typeof viewerUserId === 'string' &&
      viewerUserId.trim() === String(r.sender_id || '').trim())
  ) {
    base.viewCount = Math.max(0, Number(r.view_count || 0));
  }
  if (r.client_upload_id) {
    base.clientUploadId = r.client_upload_id;
  }
  if (r.type === 'text') {
    const poll = await pollForMessageId(r.id);
    if (poll) {
      return applyReplySnapshotPrivacy({ ...base, kind: 'poll', poll }, viewerUserId);
    }
    const rawText = typeof r.text === 'string' ? r.text : '';
    const ghostReq =
      typeof r.ghost_requester_id === 'string' && r.ghost_requester_id.trim().length >= 8
        ? r.ghost_requester_id.trim()
        : null;
    const ghostPub = Number(r.ghost_public || 0) === 1;
    const isPrivateAgentBot = r.sender_id === GHOST_AGENT_ID || r.sender_id === EDDIE_AGENT_ID;
    const userAgentCmd = isUserAgentPrivateCommandRow(r);
    let textOut = rawText;
    /** @type {boolean|undefined} */
    let ghostContentHidden;
    /** @type {boolean|undefined} */
    let ghostCanTogglePublic;
    /** @type {boolean|undefined} */
    let ghostPublicOut;
    if (ghostReq && (isPrivateAgentBot || userAgentCmd)) {
      const viewer = typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
      const canSeeFull = Boolean(viewer && (viewer === ghostReq || ghostPub));
      if (!canSeeFull) {
        if (userAgentCmd) {
          textOut = /^\s*\/(?:eddie|rivenn)\b/i.test(rawText) ? USER_EDDIE_CMD_PLACEHOLDER : USER_GHOST_CMD_PLACEHOLDER;
        } else {
          textOut = r.sender_id === EDDIE_AGENT_ID ? EDDIE_MASK_PLACEHOLDER : GHOST_MASK_PLACEHOLDER;
        }
        ghostContentHidden = true;
      } else {
        ghostPublicOut = ghostPub;
        if (viewer === ghostReq) {
          ghostCanTogglePublic = true;
        }
      }
    }
    const textPayload = {
      ...base,
      kind: 'text',
      text: textOut,
      ...(ghostContentHidden ? { ghostContentHidden: true } : {}),
      ...(ghostCanTogglePublic ? { ghostCanTogglePublic: true } : {}),
      ...(typeof ghostPublicOut === 'boolean' ? { ghostPublic: ghostPublicOut } : {}),
    };
    return applyReplySnapshotPrivacy(textPayload, viewerUserId);
  }
  if (r.type === 'voice') {
    const out = {
      ...base,
      kind: 'voice',
      mimeType: r.mime_type || 'application/octet-stream',
      durationMs:
        typeof r.duration_ms === 'number' && Number.isFinite(r.duration_ms) ? r.duration_ms : 0,
    };
    if (r.media_url) out.mediaUrl = r.media_url;
    if (r.inline_audio_base64) out.audioBase64 = r.inline_audio_base64;
    const voiceMeta = voiceTx().parseVoiceTranscriptMeta(r.voice_transcript_meta);
    if (voiceMeta) out.voiceTranscriptMeta = voiceMeta;
    const displayTr = voiceTx().displayTranscriptFromMeta(voiceMeta, r.voice_transcript);
    if (displayTr) out.voiceTranscript = displayTr;
    return applyReplySnapshotPrivacy(out, viewerUserId);
  }
  if (r.type === 'image') {
    const album = parseStoredImageAlbum(r.text);
    const isSticker = !album && parseImageStickerMeta(r.text);
    const caption = parseImageCaption(r.text);
    const out = {
      ...base,
      kind: 'image',
      mediaUrl: r.media_url,
      thumbnailUrl: r.thumbnail_url || undefined,
      width: r.width ?? undefined,
      height: r.height ?? undefined,
      ...(r.mime_type && String(r.mime_type).trim() ? { mimeType: r.mime_type } : {}),
      ...(isSticker ? { sticker: true } : {}),
      ...(caption ? { text: caption } : {}),
    };
    if (album) {
      out.mediaUrls = album;
    }
    return applyReplySnapshotPrivacy(out, viewerUserId);
  }
  if (r.type === 'video') {
    const caption = typeof r.text === 'string' ? r.text.trim() : '';
    const out = {
      ...base,
      kind: 'video',
      mediaUrl: r.media_url,
      mimeType: r.mime_type || 'video/mp4',
      width: r.width ?? undefined,
      height: r.height ?? undefined,
      ...(caption ? { text: caption } : {}),
    };
    if (typeof r.duration_ms === 'number' && Number.isFinite(r.duration_ms)) {
      out.durationMs = r.duration_ms;
    }
    const voiceMeta = voiceTx().parseVoiceTranscriptMeta(r.voice_transcript_meta);
    if (voiceMeta) out.voiceTranscriptMeta = voiceMeta;
    const displayTr = voiceTx().displayTranscriptFromMeta(voiceMeta, r.voice_transcript);
    if (displayTr) out.voiceTranscript = displayTr;
    return applyReplySnapshotPrivacy(out, viewerUserId);
  }
  if (r.type === 'location') {
    let latitude;
    let longitude;
    let label;
    try {
      const j = JSON.parse(String(r.text || '{}'));
      latitude = typeof j.latitude === 'number' ? j.latitude : undefined;
      longitude = typeof j.longitude === 'number' ? j.longitude : undefined;
      label = typeof j.label === 'string' ? j.label.trim().slice(0, 200) : undefined;
    } catch {
      latitude = undefined;
      longitude = undefined;
    }
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
    return applyReplySnapshotPrivacy(
      {
        ...base,
        kind: 'location',
        latitude,
        longitude,
        ...(label ? { label } : {}),
      },
      viewerUserId
    );
  }
  if (r.type === 'document') {
    const fileName = typeof r.text === 'string' ? r.text.trim().slice(0, 200) : 'File';
    const out = {
      ...base,
      kind: 'document',
      mediaUrl: r.media_url,
      fileName: fileName || 'File',
      mimeType: r.mime_type || 'application/octet-stream',
    };
    if (typeof r.width === 'number' && Number.isFinite(r.width)) out.sizeBytes = r.width;
    return applyReplySnapshotPrivacy(out, viewerUserId);
  }
  return null;
}

async function pollForMessageId(messageId) {
  const poll = await one(
    `SELECT id, question, is_closed, created_at
       FROM chat_polls
      WHERE message_id = ?
      LIMIT 1`,
    [messageId]
  );
  if (!poll) return null;
  const options = await many(
    `SELECT o.id, o.option_text, o.sort_order, COUNT(v.user_id)::bigint AS vote_count
       FROM chat_poll_options o
       LEFT JOIN chat_poll_votes v ON v.option_id = o.id
      WHERE o.poll_id = ?
      GROUP BY o.id, o.option_text, o.sort_order
      ORDER BY o.sort_order ASC`,
    [poll.id]
  );
  const totalVotes = options.reduce((acc, o) => acc + Number(o.vote_count || 0), 0);
  return {
    pollId: String(poll.id),
    question: String(poll.question || 'Poll'),
    isClosed: Number(poll.is_closed || 0) === 1,
    totalVotes,
    myOptionId: null,
    options: options.map((o) => ({
      optionId: String(o.id),
      text: String(o.option_text || ''),
      votes: Number(o.vote_count || 0),
    })),
  };
}

async function createPollMessage({ chatId, creatorId, question, options }) {
  if (!(await isMember(creatorId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await assertPrivateDmNotBlocked(creatorId, chatId);
  const nfBit = (await dmPrefsService.effectiveDisableSharing(chatId)) ? 1 : 0;
  const cleanQuestion = String(question || '').trim().slice(0, 220);
  const cleanOptions = Array.isArray(options)
    ? options.map((o) => String(o || '').trim().slice(0, 90)).filter(Boolean).slice(0, 6)
    : [];
  if (!cleanQuestion || cleanOptions.length < 2) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const messageId = newId();
  const pollId = `poll-${newId()}`;
  const createdAt = now();
  await q(
    `INSERT INTO messages (
      id, chat_id, sender_id, type, text, media_url, thumbnail_url,
      duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
      client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
      ghost_requester_id, ghost_public
    ) VALUES (?, ?, ?, 'text', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'sent', ?, NULL, NULL, ?, NULL, 0)`,
    [messageId, chatId, creatorId, `poll:${cleanQuestion}`, createdAt, nfBit]
  );
  await q(
    `INSERT INTO chat_polls (id, chat_id, message_id, creator_user_id, question, is_closed, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    [pollId, chatId, messageId, creatorId, cleanQuestion, createdAt]
  );
  for (let i = 0; i < cleanOptions.length; i += 1) {
    await q(
      `INSERT INTO chat_poll_options (id, poll_id, option_text, sort_order)
       VALUES (?, ?, ?, ?)`,
      [`pollopt-${newId()}`, pollId, cleanOptions[i], i]
    );
  }
  const row = await one('SELECT * FROM messages WHERE id = ?', [messageId]);
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(nRow(row), overlay, creatorId);
}

async function votePoll({ chatId, pollId, userId, optionId }) {
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const poll = await one(
    `SELECT id, message_id, is_closed FROM chat_polls WHERE id = ? AND chat_id = ? LIMIT 1`,
    [pollId, chatId]
  );
  if (!poll) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (Number(poll.is_closed || 0) === 1) {
    const err = new Error('POLL_CLOSED');
    err.code = 'POLL_CLOSED';
    throw err;
  }
  const opt = await one(
    `SELECT id FROM chat_poll_options WHERE id = ? AND poll_id = ? LIMIT 1`,
    [optionId, pollId]
  );
  if (!opt) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  await q(
    `INSERT INTO chat_poll_votes (poll_id, user_id, option_id, voted_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (poll_id, user_id)
     DO UPDATE SET option_id = EXCLUDED.option_id, voted_at = EXCLUDED.voted_at`,
    [pollId, userId, optionId, now()]
  );
  const row = await one('SELECT * FROM messages WHERE id = ?', [poll.message_id]);
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  const payload = await rowToPayload(nRow(row), overlay, userId);
  if (payload && payload.kind === 'poll' && payload.poll) {
    payload.poll.myOptionId = optionId;
  }
  return payload;
}

const DISCUSSION_TTL_MS = 4 * 60 * 60 * 1000;

function formatDiscussionTimeLeft(endsAt, at = now()) {
  const end = Number(endsAt || 0);
  if (!end) return '';
  const ms = end - at;
  if (ms <= 0) return 'ended';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}h ${m}m left`;
  if (m > 0) return `${m}m left`;
  return '<1m left';
}

async function isDiscussionSessionActive(chatId, rootMessageId) {
  const rid = typeof rootMessageId === 'string' ? rootMessageId.trim().slice(0, 64) : '';
  if (!rid) return false;
  const sess = await one(
    `SELECT ends_at, closed_at FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? LIMIT 1`,
    [chatId, rid]
  );
  if (!sess) return false;
  const closed = sess.closed_at != null && Number(sess.closed_at) > 0;
  const ends = Number(sess.ends_at || 0);
  return !closed && now() <= ends;
}

async function openDiscussionSession({ chatId, rootMessageId, requesterUserId }) {
  const rid = typeof rootMessageId === 'string' ? rootMessageId.trim().slice(0, 64) : '';
  const req = typeof requesterUserId === 'string' ? requesterUserId.trim() : '';
  if (!rid || !req) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  if (!(await isMember(req, chatId))) {
    const e = new Error('FORBIDDEN');
    e.code = 'FORBIDDEN';
    throw e;
  }
  const openedAt = now();
  const endsAt = openedAt + DISCUSSION_TTL_MS;
  const existingSess = await one(
    `SELECT id FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? LIMIT 1`,
    [chatId, rid]
  );
  if (existingSess) {
    await q(
      `UPDATE chat_discussion_sessions SET opened_at = ?, ends_at = ?, closed_at = NULL, closed_by_user_id = NULL, requester_user_id = ? WHERE id = ?`,
      [openedAt, endsAt, req, existingSess.id]
    );
  } else {
    await q(
      `INSERT INTO chat_discussion_sessions (id, chat_id, root_message_id, requester_user_id, opened_at, ends_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [newId(), chatId, rid, req, openedAt, endsAt]
    );
  }
  return { openedAt, endsAt, timeLeftLabel: formatDiscussionTimeLeft(endsAt, openedAt) };
}

async function listActiveDiscussionSessions(chatId, viewerUserId) {
  if (!(await isMember(viewerUserId, chatId))) return [];
  const t = now();
  const rows = await many(
    `SELECT s.root_message_id, s.ends_at, s.opened_at, s.requester_user_id,
            m.text AS root_text, m.created_at AS root_created_at,
            u.display_name AS root_sender_name
       FROM chat_discussion_sessions s
       LEFT JOIN messages m ON m.id = s.root_message_id AND m.chat_id = s.chat_id
       LEFT JOIN users u ON u.id = m.sender_id
      WHERE s.chat_id = ?
        AND (s.closed_at IS NULL OR s.closed_at = 0)
        AND s.ends_at > ?
      ORDER BY s.ends_at ASC`,
    [chatId, t]
  );
  return rows.map((row) => {
    const rootId = String(row.root_message_id || '').trim();
    const rawText = String(row.root_text || '')
      .trim()
      .replace(/\s+/g, ' ');
    const endsAt = Number(row.ends_at || 0);
    return {
      rootMessageId: rootId,
      endsAt,
      openedAt: Number(row.opened_at || 0),
      requesterUserId: String(row.requester_user_id || '').trim(),
      timeLeftLabel: formatDiscussionTimeLeft(endsAt, t),
      previewText: rawText ? rawText.slice(0, 100) : 'Earlier message',
      rootSenderName: String(row.root_sender_name || '').trim() || 'Member',
      rootSentAt: Number(row.root_created_at || row.opened_at || t),
    };
  });
}

async function assertDiscussionThreadPostAllowed(chatId, anchorMessageId) {
  const anchor =
    typeof anchorMessageId === 'string' ? anchorMessageId.trim().slice(0, 64) : '';
  if (!anchor) return;
  const officialBroadcastService = require('./officialBroadcastService');
  if (await officialBroadcastService.isOfficialBroadcastChannelChat(chatId)) {
    await officialBroadcastService.assertOfficialDiscussionMayPost(chatId, anchor);
    return;
  }
  const sess = await one(
    `SELECT ends_at, closed_at FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? LIMIT 1`,
    [chatId, anchor]
  );
  if (!sess) return;
  const closed = sess.closed_at != null && Number(sess.closed_at) > 0;
  const ends = Number(sess.ends_at || 0);
  if (closed || now() > ends) {
    const err = new Error('DISCUSSION_CLOSED');
    err.code = 'DISCUSSION_CLOSED';
    throw err;
  }
}

async function insertDiscussionProposal({
  chatId,
  rootMessageId,
  requesterUserId,
  requesterCommandMessageId,
  pollId,
  yesOptionId,
}) {
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO chat_discussion_proposals (
      id, chat_id, root_message_id, requester_user_id, requester_command_message_id, poll_id, yes_option_id, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
    [id, chatId, rootMessageId, requesterUserId, requesterCommandMessageId || null, pollId, yesOptionId, t]
  );
}

async function maybeFinalizeDiscussionPollAfterVote({ chatId, pollId }) {
  const proposal = await one(
    `SELECT * FROM chat_discussion_proposals WHERE poll_id = ? AND status = 'pending' LIMIT 1`,
    [pollId]
  );
  if (!proposal) return null;
  const mcRow = await one(`SELECT COUNT(*) AS c FROM chat_members WHERE chat_id = ?`, [chatId]);
  const memberCount = Math.max(1, Number(mcRow?.c || 1));
  const yesRow = await one(
    `SELECT COUNT(*) AS c FROM chat_poll_votes WHERE poll_id = ? AND option_id = ?`,
    [pollId, proposal.yes_option_id]
  );
  const yesVotes = Math.max(0, Number(yesRow?.c || 0));
  const threshold = Math.max(2, Math.ceil(memberCount * 0.25));
  if (yesVotes < threshold) return null;

  const openedAt = now();
  const endsAt = openedAt + DISCUSSION_TTL_MS;
  const sessionId = newId();
  const rootId = String(proposal.root_message_id || '').trim();
  const reqUser = String(proposal.requester_user_id || '').trim();

  await q(`UPDATE chat_discussion_proposals SET status = 'opened' WHERE id = ?`, [proposal.id]);
  await q(`UPDATE chat_polls SET is_closed = 1 WHERE id = ?`, [pollId]);

  const existingSess = await one(
    `SELECT id FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? LIMIT 1`,
    [chatId, rootId]
  );
  if (existingSess) {
    await q(
      `UPDATE chat_discussion_sessions SET opened_at = ?, ends_at = ?, closed_at = NULL, closed_by_user_id = NULL, requester_user_id = ? WHERE id = ?`,
      [openedAt, endsAt, reqUser, existingSess.id]
    );
  } else {
    await q(
      `INSERT INTO chat_discussion_sessions (id, chat_id, root_message_id, requester_user_id, opened_at, ends_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [sessionId, chatId, rootId, reqUser, openedAt, endsAt]
    );
  }

  const pollMeta = await one(`SELECT message_id FROM chat_polls WHERE id = ? LIMIT 1`, [pollId]);
  const pollMessageId = pollMeta?.message_id ? String(pollMeta.message_id) : '';

  const eddieService = require('./eddieService');
  const seed = await eddieService.seedDiscussionThreadWelcome({
    chatId,
    rootMessageId: rootId,
  });

  return {
    didOpen: true,
    pollMessageId,
    seedId: seed?.id ? String(seed.id) : null,
  };
}

async function getDiscussionSessionForRoot(chatId, rootMessageId, viewerUserId) {
  const rid = typeof rootMessageId === 'string' ? rootMessageId.trim().slice(0, 64) : '';
  if (!rid) return null;
  const officialBroadcastService = require('./officialBroadcastService');
  if (await officialBroadcastService.isOfficialBroadcastChannelChat(chatId)) {
    return officialBroadcastService.getOfficialDiscussionSession(chatId, rid, viewerUserId);
  }
  if (!(await isMember(viewerUserId, chatId))) return null;
  const sess = await one(
    `SELECT id, requester_user_id, ends_at, closed_at FROM chat_discussion_sessions WHERE chat_id = ? AND root_message_id = ? ORDER BY opened_at DESC LIMIT 1`,
    [chatId, rid]
  );
  if (!sess) return { hasSession: false, active: false, canClose: false, endsAt: null, closed: false, requesterUserId: '' };
  const closed = sess.closed_at != null && Number(sess.closed_at) > 0;
  const ends = Number(sess.ends_at || 0);
  const expired = !closed && now() > ends;
  const active = !closed && !expired;
  const req = String(sess.requester_user_id || '').trim();
  const viewer = String(viewerUserId || '').trim();
  const canClose = active && viewer === req;
  return {
    hasSession: true,
    active,
    canClose,
    endsAt: ends,
    closed: closed || expired,
    requesterUserId: req,
  };
}

async function closeDiscussionSession({ chatId, rootMessageId, userId }) {
  const rid = typeof rootMessageId === 'string' ? rootMessageId.trim().slice(0, 64) : '';
  const uid = typeof userId === 'string' ? userId.trim() : '';
  if (!rid || !uid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  if (!(await isMember(uid, chatId))) {
    const e = new Error('FORBIDDEN');
    e.code = 'FORBIDDEN';
    throw e;
  }
  const meta = await getDiscussionSessionForRoot(chatId, rid, uid);
  if (!meta || !meta.active || !meta.canClose) {
    const e = new Error('FORBIDDEN');
    e.code = 'FORBIDDEN';
    throw e;
  }
  const t = now();
  await q(
    `UPDATE chat_discussion_sessions SET closed_at = ?, closed_by_user_id = ? WHERE chat_id = ? AND root_message_id = ? AND closed_at IS NULL`,
    [t, uid, chatId, rid]
  );
  return { ok: true, closedAt: t };
}

async function listThreadReplies(chatId, parentMessageId, { limit = 80, before, viewerUserId = null } = {}) {
  const parentId =
    typeof parentMessageId === 'string' ? parentMessageId.trim().slice(0, 64) : '';
  if (!parentId) return [];
  const parent = nRow(
    await one('SELECT id FROM messages WHERE id = ? AND chat_id = ?', [parentId, chatId])
  );
  if (!parent) return [];

  const lim = Math.min(200, Math.max(1, Number(limit) || 80));
  const overlayNoForward = await dmPrefsService.effectiveDisableSharing(chatId);
  const viewer =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
  const dmRow = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  const chatContext = { isPrivateDm: Boolean(dmRow) };

  if (before) {
    const beforeRow = nRow(
      await one(
        'SELECT created_at FROM messages WHERE id = ? AND chat_id = ? AND reply_to_message_id = ?',
        [before, chatId, parentId]
      )
    );
    if (!beforeRow) return [];
    const rows = await many(
      `SELECT * FROM messages WHERE chat_id = ? AND reply_to_message_id = ? AND created_at < ?
       ORDER BY created_at DESC LIMIT ?`,
      [chatId, parentId, beforeRow.created_at, lim]
    );
    const ordered = rows.reverse().map(nRow).filter((r) => viewerMaySeeMessageRow(r, viewer));
    const visible = await filterRowsHiddenFromViewer(ordered, viewer);
    const payloads = await Promise.all(
      visible.map((r) => rowToPayload(r, overlayNoForward, viewer, chatContext))
    );
    return payloads.filter(Boolean);
  }

  const rows = await many(
    `SELECT * FROM messages WHERE chat_id = ? AND reply_to_message_id = ?
     ORDER BY created_at ASC LIMIT ?`,
    [chatId, parentId, lim]
  );
  const ordered = rows.map(nRow).filter((r) => viewerMaySeeMessageRow(r, viewer));
  const visible = await filterRowsHiddenFromViewer(ordered, viewer);
  const payloads = await Promise.all(
    visible.map((r) => rowToPayload(r, overlayNoForward, viewer, chatContext))
  );
  return payloads.filter(Boolean);
}

async function listMessages(chatId, { limit = 80, before, viewerUserId = null } = {}) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 80));
  /** Fetch extra rows before filtering so hidden-for-viewer messages do not shrink pages too much. */
  const fetchCap = Math.min(350, Math.max(lim * 8, lim));
  try {
    await dmPrefsService.purgeExpiredForDmChat(chatId);
  } catch (e) {
    console.warn('[dm purge]', e instanceof Error ? e.message : e);
  }
  const overlayNoForward = await dmPrefsService.effectiveDisableSharing(chatId);
  const viewer =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
  const dmRow = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  const chatContext = { isPrivateDm: Boolean(dmRow) };
  if (before) {
    const beforeRow = nRow(
      await one('SELECT created_at FROM messages WHERE id = ? AND chat_id = ?', [before, chatId])
    );
    if (!beforeRow) return [];
    const rows = await many(
      `SELECT * FROM messages WHERE chat_id = ? AND created_at < ? AND reply_to_message_id IS NULL
       ORDER BY created_at DESC LIMIT ?`,
      [chatId, beforeRow.created_at, fetchCap]
    );
    const ordered = rows.reverse().map(nRow).filter((r) => viewerMaySeeMessageRow(r, viewer));
    const visible = await filterRowsHiddenFromViewer(ordered, viewer);
    const trimmed = visible.length > lim ? visible.slice(-lim) : visible;
    const payloads = await Promise.all(
      trimmed.map((r) => rowToPayload(r, overlayNoForward, viewer, chatContext))
    );
    return payloads.filter(Boolean);
  }
  const rows = await many(
    `SELECT * FROM messages WHERE chat_id = ? AND reply_to_message_id IS NULL
     ORDER BY created_at DESC LIMIT ?`,
    [chatId, fetchCap]
  );
  const ordered = rows.reverse().map(nRow).filter((r) => viewerMaySeeMessageRow(r, viewer));
  const visible = await filterRowsHiddenFromViewer(ordered, viewer);
  const trimmed = visible.length > lim ? visible.slice(-lim) : visible;
  const payloads = await Promise.all(
    trimmed.map((r) => rowToPayload(r, overlayNoForward, viewer, chatContext))
  );
  return payloads.filter(Boolean);
}

async function createMessage({ chatId, senderId, body }) {
  if (!(await isMember(senderId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const officialBroadcastService = require('./officialBroadcastService');
  await officialBroadcastService.assertUserMaySend(chatId, senderId, body);
  senderId = await officialBroadcastService.resolveBroadcastSenderId(chatId, senderId, body);
  const mutedRow = await one('SELECT posting_muted_until FROM users WHERE id = ? LIMIT 1', [senderId]);
  if (mutedRow && Number(mutedRow.posting_muted_until || 0) > Date.now()) {
    const err = new Error('MUTED');
    err.code = 'MUTED';
    throw err;
  }
  await assertPrivateDmNotBlocked(senderId, chatId);

  const viewerForPayload =
    (senderId === GHOST_AGENT_ID || senderId === EDDIE_AGENT_ID) &&
    typeof body.ghostRequesterId === 'string' &&
    body.ghostRequesterId.trim().length >= 8
      ? body.ghostRequesterId.trim()
      : senderId;

  const nfBit = (await dmPrefsService.effectiveDisableSharing(chatId)) ? 1 : 0;

  const type = body.type;
  const clientUploadId =
    typeof body.clientUploadId === 'string' && body.clientUploadId.length < 128
      ? body.clientUploadId.trim()
      : null;

  if (clientUploadId) {
    const dup = nRow(
      await one(
        'SELECT * FROM messages WHERE chat_id = ? AND client_upload_id = ? LIMIT 1',
        [chatId, clientUploadId]
      )
    );
    if (dup) {
      const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
      return await rowToPayload(dup, overlay, viewerForPayload);
    }
  }

  const id = newId();
  const createdAt = now();
  const status = 'sent';
  const threadAnchor =
    typeof body.threadAnchorMessageId === 'string' ? body.threadAnchorMessageId.trim() : '';
  const quoteId =
    typeof body.quoteMessageId === 'string'
      ? body.quoteMessageId.trim()
      : !threadAnchor && typeof body.replyToMessageId === 'string'
        ? body.replyToMessageId.trim()
        : '';
  const rf = await resolveReplyForInsert(chatId, threadAnchor || null, quoteId || null);
  if (rf.reply_to_message_id) {
    await assertDiscussionThreadPostAllowed(chatId, rf.reply_to_message_id);
  }
  const supportThread = await supportThreadInfo(chatId);
  const adminSender = supportThread ? await isAdminUser(senderId) : false;
  const senderKind = supportThread && adminSender ? 'support' : 'member';
  const authoredByUserId = senderKind === 'support' ? senderId : null;
  if (supportThread) {
    await q('UPDATE support_threads SET updated_at = ? WHERE chat_id = ?', [createdAt, chatId]).catch(() => {});
  }

  if (type === 'text') {
    let text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    if (!text) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const circleSpaceService = require('./circleSpaceService');
    const mod = await circleSpaceService.tryCircleAdminModerationCommand({ chatId, senderId, text });
    if (mod?.notice) {
      text = mod.notice.slice(0, 4000);
    }
    const userAgentRequester =
      senderId !== GHOST_AGENT_ID && senderId !== EDDIE_AGENT_ID && isUserAgentSlashCommandText(text)
        ? senderId
        : null;
    const ghostRequesterIdForInsert =
      (senderId === GHOST_AGENT_ID || senderId === EDDIE_AGENT_ID) &&
      typeof body.ghostRequesterId === 'string' &&
      body.ghostRequesterId.trim().length >= 8
        ? body.ghostRequesterId.trim()
        : userAgentRequester;
    const ghostPublicForInsert =
      body.ghostPublic === true || (senderId === GHOST_AGENT_ID && !ghostRequesterIdForInsert) ? 1 : 0;
    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'text', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        text,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        ghostRequesterIdForInsert,
        ghostPublicForInsert,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(
      nRow(await one('SELECT * FROM messages WHERE id = ?', [id])),
      overlay,
      viewerForPayload
    );
  }

  if (type === 'voice') {
    const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
    const inline = typeof body.audioBase64 === 'string' ? body.audioBase64 : '';
    if (!mediaUrl && (!inline || inline.length > MAX_INLINE_AUDIO)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const durationMs =
      typeof body.durationMs === 'number' && Number.isFinite(body.durationMs)
        ? Math.max(0, Math.min(600_000, Math.round(body.durationMs)))
        : 0;
    const mimeType =
      typeof body.mimeType === 'string'
        ? body.mimeType.split(';')[0].trim().slice(0, 96)
        : 'application/octet-stream';
    const voiceTranscript =
      typeof body.voiceTranscript === 'string'
        ? body.voiceTranscript.replace(/\s+/g, ' ').trim().slice(0, 4000)
        : '';

    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'voice', NULL, ?, NULL, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        mediaUrl || null,
        durationMs,
        mimeType,
        inline || null,
        voiceTranscript || null,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlayV = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])), overlayV, senderId);
  }

  if (type === 'image') {
    const MAX_ALBUM = 12;
    const albumFromBody = Array.isArray(body.imageAlbum)
      ? body.imageAlbum
          .map((u) => (typeof u === 'string' ? u.trim().slice(0, 2048) : ''))
          .filter((u) => u.length > 0)
      : [];
    const album = albumFromBody.length >= 2 ? albumFromBody.slice(0, MAX_ALBUM) : null;
    const singleMediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
    const mediaUrl = album ? album[0] : singleMediaUrl;
    if (!mediaUrl) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const stickerBit =
      !album &&
      body &&
      (body.sticker === true || body.sticker === 'true' || body.sticker === 1);
    const caption =
      typeof body.text === 'string'
        ? body.text.trim().slice(0, 4000)
        : typeof body.caption === 'string'
          ? body.caption.trim().slice(0, 4000)
          : '';
    const textForRow = buildImageTextForRow({ album, stickerBit, caption });
    const thumbnailUrl =
      typeof body.thumbnailUrl === 'string' ? body.thumbnailUrl.trim().slice(0, 2048) : null;
    const mimeType =
      typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().slice(0, 96) : null;
    const width =
      typeof body.width === 'number' && Number.isFinite(body.width) ? Math.round(body.width) : null;
    const height =
      typeof body.height === 'number' && Number.isFinite(body.height)
        ? Math.round(body.height)
        : null;

    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'image', ?, ?, ?, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        textForRow,
        mediaUrl,
        thumbnailUrl,
        mimeType,
        width,
        height,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlayI = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])), overlayI, senderId);
  }

  if (type === 'video') {
    const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
    if (!mediaUrl) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const thumbnailUrl =
      typeof body.thumbnailUrl === 'string' ? body.thumbnailUrl.trim().slice(0, 2048) : null;
    const mimeType =
      typeof body.mimeType === 'string' ? body.mimeType.split(';')[0].trim().slice(0, 96) : 'video/mp4';
    const width =
      typeof body.width === 'number' && Number.isFinite(body.width) ? Math.round(body.width) : null;
    const height =
      typeof body.height === 'number' && Number.isFinite(body.height)
        ? Math.round(body.height)
        : null;
    const durationMs =
      typeof body.durationMs === 'number' && Number.isFinite(body.durationMs)
        ? Math.max(0, Math.min(3_600_000, Math.round(body.durationMs)))
        : null;
    const caption =
      typeof body.text === 'string'
        ? body.text.trim().slice(0, 4000)
        : typeof body.caption === 'string'
          ? body.caption.trim().slice(0, 4000)
          : '';

    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'video', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        caption || null,
        mediaUrl,
        thumbnailUrl,
        durationMs,
        mimeType,
        width,
        height,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlayVi = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])), overlayVi, senderId);
  }

  if (type === 'location') {
    const latitude =
      typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
    const longitude =
      typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;
    if (latitude == null || longitude == null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const label = typeof body.label === 'string' ? body.label.trim().slice(0, 200) : '';
    const text = JSON.stringify({
      latitude,
      longitude,
      ...(label ? { label } : {}),
    });
    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'location', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        text,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlayLoc = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])), overlayLoc, senderId);
  }

  if (type === 'document') {
    const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
    if (!mediaUrl) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const fileName =
      typeof body.fileName === 'string'
        ? body.fileName.trim().slice(0, 200)
        : typeof body.text === 'string'
          ? body.text.trim().slice(0, 200)
          : 'File';
    const mimeType =
      typeof body.mimeType === 'string'
        ? body.mimeType.split(';')[0].trim().slice(0, 96)
        : 'application/octet-stream';
    const sizeBytes =
      typeof body.sizeBytes === 'number' && Number.isFinite(body.sizeBytes)
        ? Math.max(0, Math.min(512_000_000, Math.round(body.sizeBytes)))
        : null;
    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'document', ?, ?, NULL, NULL, ?, ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?)`,
      [
        id,
        chatId,
        senderId,
        fileName || 'File',
        mediaUrl,
        mimeType,
        sizeBytes,
        clientUploadId,
        status,
        createdAt,
        rf.reply_to_message_id,
        rf.reply_to_snapshot,
        nfBit,
        authoredByUserId,
        senderKind,
      ]
    );
    const overlayDoc = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])), overlayDoc, senderId);
  }

  const err = new Error('BAD_REQUEST');
  err.code = 'BAD_REQUEST';
  throw err;
}

/** Circle admin / group creator may remove another member's message for everyone. */
async function canModerateDeleteInChat(userId, chatId) {
  const uid = String(userId || '').trim();
  const cid = String(chatId || '').trim();
  if (uid.length < 8 || !cid) return false;

  const circleRow = await one(
    `SELECT c.id AS circle_id, cr.owner_user_id
       FROM circles c
       LEFT JOIN circle_registry cr ON cr.circle_id = c.id
      WHERE c.chat_id = ?
      LIMIT 1`,
    [cid]
  );
  if (circleRow) {
    const ownerId =
      circleRow.owner_user_id != null ? String(circleRow.owner_user_id).trim() : '';
    if (ownerId && ownerId === uid) return true;
    const binding = await one(
      `SELECT 1 AS ok FROM circle_admin_bindings WHERE circle_id = ? AND user_id = ? LIMIT 1`,
      [String(circleRow.circle_id), uid]
    );
    if (binding) return true;
  }

  const groupRow = await one(
    `SELECT creator_user_id FROM user_groups WHERE chat_id = ? LIMIT 1`,
    [cid]
  );
  if (groupRow) {
    const creator =
      groupRow.creator_user_id != null ? String(groupRow.creator_user_id).trim() : '';
    if (creator && creator === uid) return true;
  }

  return false;
}

async function filterRowsHiddenFromViewer(rows, viewerUserId) {
  const viewer =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
  if (!viewer || !rows.length) return rows;
  const ids = rows.map((r) => String(r.id || '')).filter(Boolean);
  if (ids.length === 0) return rows;
  const ph = ids.map(() => '?').join(',');
  const hidden = await many(
    `SELECT message_id FROM message_user_hides WHERE user_id = ? AND message_id IN (${ph})`,
    [viewer, ...ids]
  );
  const hiddenSet = new Set(hidden.map((r) => String(r.message_id)));
  return rows.filter((r) => !hiddenSet.has(String(r.id)));
}

/** Members of any chat (circle, group, DM) for moderator pickers. */
async function listChatMembers(viewerUserId, chatId) {
  const uid = String(viewerUserId || '').trim();
  const cid = String(chatId || '').trim();
  if (uid.length < 8 || !cid) return null;
  if (!(await isMember(uid, cid))) return null;
  const rows = await many(
    `SELECT u.id AS user_id,
            COALESCE(NULLIF(TRIM(u.display_name), ''), 'Member') AS display_name,
            u.avatar_url AS avatar_url
       FROM chat_members cm
       JOIN users u ON u.id = cm.user_id
      WHERE cm.chat_id = ?
      ORDER BY LOWER(COALESCE(NULLIF(TRIM(u.display_name), ''), u.circle_id, u.id)) ASC
      LIMIT 500`,
    [cid]
  );
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: String(r.display_name || 'Member'),
    avatarUrl: r.avatar_url != null ? String(r.avatar_url) : null,
  }));
}

/** Moderator hides a message from specific members (they no longer receive/list it). */
async function hideMessageForUsers({ chatId, messageId, actorUserId, userIds }) {
  const actor = String(actorUserId || '').trim();
  const cid = String(chatId || '').trim();
  const mid = String(messageId || '').trim();
  if (actor.length < 8 || !cid || !mid) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (!(await isMember(actor, cid))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (!(await canModerateDeleteInChat(actor, cid))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(await one('SELECT id, deleted_at FROM messages WHERE id = ? AND chat_id = ?', [mid, cid]));
  if (!row || row.deleted_at != null) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const raw = Array.isArray(userIds) ? userIds : [];
  const unique = [...new Set(raw.map((id) => String(id || '').trim()).filter((id) => id.length >= 8))];
  if (unique.length === 0) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const hiddenAt = now();
  const hiddenUserIds = [];
  for (const targetId of unique) {
    const member = await one(
      'SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1',
      [cid, targetId]
    );
    if (!member) continue;
    await q(
      `INSERT INTO message_user_hides (message_id, chat_id, user_id, hidden_by, hidden_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (message_id, user_id) DO UPDATE SET
         hidden_by = excluded.hidden_by,
         hidden_at = excluded.hidden_at`,
      [mid, cid, targetId, actor, hiddenAt]
    );
    hiddenUserIds.push(targetId);
  }
  if (hiddenUserIds.length === 0) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  return { messageId: mid, chatId: cid, hiddenUserIds, hiddenAt };
}

async function deleteMessageForEveryone({ chatId, messageId, userId }) {
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId])
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const canDeleteAsSender = row.sender_id === userId;
  const canDeleteAsSupportAuthor =
    String(row.sender_kind || '').toLowerCase() === 'support' &&
    typeof row.authored_by_user_id === 'string' &&
    row.authored_by_user_id === userId;
  const canDeleteAsModerator =
    !canDeleteAsSender &&
    !canDeleteAsSupportAuthor &&
    (await canModerateDeleteInChat(userId, chatId));
  if (!canDeleteAsSender && !canDeleteAsSupportAuthor && !canDeleteAsModerator) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (row.deleted_at != null && row.deleted_at > 0) {
    const overlay0 = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(row, overlay0, userId);
  }

  if (canDeleteAsModerator) {
    const deletedAt = now();
    await q(
      `UPDATE messages SET
        deleted_at = ?,
        moderated_by = ?,
        moderation_kind = ?,
        recall_payload = NULL,
        text = NULL,
        media_url = NULL,
        thumbnail_url = NULL,
        inline_audio_base64 = NULL,
        voice_transcript = NULL,
        duration_ms = NULL,
        mime_type = NULL,
        width = NULL,
        height = NULL
      WHERE id = ? AND chat_id = ?`,
      [deletedAt, userId, 'moderator', messageId, chatId]
    );
    const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
    const overlayMod = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(updated, overlayMod, userId);
  }

  const age = now() - row.created_at;
  if (age > TWENTY_FOUR_H_MS) {
    const err = new Error('DELETE_EXPIRED');
    err.code = 'DELETE_EXPIRED';
    throw err;
  }
  const deletedAt = now();
  /** Snapshot content so the sender can recall within RECALL_WINDOW_MS. */
  const recallSnapshot = JSON.stringify({
    type: r0Type(row),
    text: row.text ?? null,
    media_url: row.media_url ?? null,
    thumbnail_url: row.thumbnail_url ?? null,
    inline_audio_base64: row.inline_audio_base64 ?? null,
    voice_transcript: row.voice_transcript ?? null,
    voice_transcript_meta: row.voice_transcript_meta ?? null,
    duration_ms: row.duration_ms ?? null,
    mime_type: row.mime_type ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
  });
  await q(
    `UPDATE messages SET
      deleted_at = ?,
      recall_payload = ?,
      text = NULL,
      media_url = NULL,
      thumbnail_url = NULL,
      inline_audio_base64 = NULL,
      voice_transcript = NULL,
      duration_ms = NULL,
      mime_type = NULL,
      width = NULL,
      height = NULL
    WHERE id = ? AND chat_id = ?`,
    [deletedAt, recallSnapshot, messageId, chatId]
  );
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay1 = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay1, userId);
}

function r0Type(row) {
  const t = String(row.type || 'text').toLowerCase();
  return t || 'text';
}

/** Sender restores their own deleted message within the recall window. */
async function recallDeletedMessage({ chatId, messageId, userId }) {
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId])
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.sender_id || '') !== String(userId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const deletedAt = Number(row.deleted_at || 0);
  if (!(deletedAt > 0)) {
    const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
    return await rowToPayload(row, overlay, userId);
  }
  if (isGhostModeratedRow(row) || isAdminModeratedRow(row)) {
    const err = new Error('RECALL_FORBIDDEN');
    err.code = 'RECALL_FORBIDDEN';
    throw err;
  }
  const snapshot = parseRecallPayload(row);
  if (!snapshot || now() > deletedAt + RECALL_WINDOW_MS) {
    const err = new Error('RECALL_EXPIRED');
    err.code = 'RECALL_EXPIRED';
    throw err;
  }
  await q(
    `UPDATE messages SET
      deleted_at = NULL,
      recall_payload = NULL,
      text = ?,
      media_url = ?,
      thumbnail_url = ?,
      inline_audio_base64 = ?,
      voice_transcript = ?,
      duration_ms = ?,
      mime_type = ?,
      width = ?,
      height = ?
    WHERE id = ? AND chat_id = ?`,
    [
      snapshot.text ?? null,
      snapshot.media_url ?? null,
      snapshot.thumbnail_url ?? null,
      snapshot.inline_audio_base64 ?? null,
      snapshot.voice_transcript ?? null,
      snapshot.duration_ms ?? null,
      snapshot.mime_type ?? null,
      snapshot.width ?? null,
      snapshot.height ?? null,
      messageId,
      chatId,
    ]
  );
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay, userId);
}

/** Sender edits their own text message; marks it edited. */
async function editMessageText({ chatId, messageId, userId, text }) {
  const nextText = typeof text === 'string' ? text.trim() : '';
  if (!nextText) {
    const err = new Error('EMPTY_TEXT');
    err.code = 'EMPTY_TEXT';
    throw err;
  }
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId])
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.sender_id || '') !== String(userId)) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (row.deleted_at != null && row.deleted_at > 0) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.type || 'text').toLowerCase() !== 'text') {
    const err = new Error('EDIT_UNSUPPORTED');
    err.code = 'EDIT_UNSUPPORTED';
    throw err;
  }
  await q(`UPDATE messages SET text = ?, edited_at = ? WHERE id = ? AND chat_id = ?`, [
    nextText,
    now(),
    messageId,
    chatId,
  ]);
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay, userId);
}

/**
 * Per-chat counts of messages sent by `userId`, grouped for a lightweight “storage” overview.
 * Text rows are classified exclusively: music URLs → music; file-style URLs → files; other http(s) → links.
 */
async function summarizeUserStorageInChat({ userId, chatId }) {
  const ok = await isMember(userId, chatId);
  if (!ok) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = await one(
    `WITH scoped AS (
      SELECT m.*,
        EXISTS (SELECT 1 FROM chat_polls p WHERE p.message_id = m.id) AS is_poll
      FROM messages m
      WHERE m.chat_id = ?
        AND m.sender_id = ?
        AND m.deleted_at IS NULL
    )
    SELECT
      COUNT(*) FILTER (WHERE type IN ('image', 'video'))::bigint AS media_total,
      COUNT(*) FILTER (WHERE type = 'image')::bigint AS media_images,
      COUNT(*) FILTER (WHERE type = 'video')::bigint AS media_videos,
      COUNT(*) FILTER (WHERE type = 'voice')::bigint AS voice_n,
      COUNT(*) FILTER (
        WHERE type = 'text' AND NOT is_poll
          AND COALESCE(text, '') <> ''
          AND text ~* 'https?://'
          AND text ~* '(open\\.spotify\\.com|spotify\\.com/track|spotify\\.link|music\\.apple\\.com|on\\.apple\\.com|soundcloud\\.com|deezer\\.com|tidal\\.com)'
      )::bigint AS music_n,
      COUNT(*) FILTER (
        WHERE type = 'text' AND NOT is_poll
          AND COALESCE(text, '') <> ''
          AND text ~* 'https?://'
          AND text !~* '(open\\.spotify\\.com|spotify\\.com/track|spotify\\.link|music\\.apple\\.com|on\\.apple\\.com|soundcloud\\.com|deezer\\.com|tidal\\.com)'
          AND text ~* '(\\.(pdf|zip|rar|7z|doc|docx|xls|xlsx|ppt|pptx)(\\?|$)|drive\\.google\\.com|dropbox\\.com/|icloud\\.com)'
      )::bigint AS files_n,
      COUNT(*) FILTER (
        WHERE type = 'text' AND NOT is_poll
          AND COALESCE(text, '') <> ''
          AND text ~* 'https?://'
          AND text !~* '(open\\.spotify\\.com|spotify\\.com/track|spotify\\.link|music\\.apple\\.com|on\\.apple\\.com|soundcloud\\.com|deezer\\.com|tidal\\.com)'
          AND text !~* '(\\.(pdf|zip|rar|7z|doc|docx|xls|xlsx|ppt|pptx)(\\?|$)|drive\\.google\\.com|dropbox\\.com/|icloud\\.com)'
      )::bigint AS links_n
    FROM scoped`,
    [chatId, userId]
  );
  const r = nRow(row || {});
  const num = (k) => Math.max(0, Number(r[k] ?? 0));
  return {
    mediaTotal: num('media_total'),
    mediaImages: num('media_images'),
    mediaVideos: num('media_videos'),
    voice: num('voice_n'),
    music: num('music_n'),
    files: num('files_n'),
    links: num('links_n'),
  };
}

/** Matches `text` written for sticker sends (`JSON.stringify({ sticker: true })`). */
const STICKER_ROW_TEXT = '{"sticker":true}';

async function listUserSentMedia({ userId, kind = 'image', limit = 100 }) {
  const k = String(kind || '').toLowerCase();
  let mediaType;
  let extraWhere = '';
  let responseKind;

  if (k === 'video') {
    mediaType = 'video';
    responseKind = 'video';
  } else if (k === 'voice') {
    mediaType = 'voice';
    responseKind = 'voice';
  } else if (k === 'sticker') {
    mediaType = 'image';
    responseKind = 'sticker';
    extraWhere = ` AND TRIM(COALESCE(text, '')) = '${STICKER_ROW_TEXT.replace(/'/g, "''")}'`;
  } else {
    mediaType = 'image';
    responseKind = 'image';
    extraWhere = ` AND TRIM(COALESCE(text, '')) <> '${STICKER_ROW_TEXT.replace(/'/g, "''")}'`;
  }

  const lim = Math.min(200, Math.max(1, Number(limit) || 100));
  const rows = await many(
    `SELECT id, chat_id, media_url, thumbnail_url, width, height, created_at
       FROM messages
      WHERE sender_id = ?
        AND type = ?
        AND deleted_at IS NULL
        AND media_url IS NOT NULL
        ${extraWhere}
      ORDER BY created_at DESC
      LIMIT ?`,
    [userId, mediaType, lim]
  );
  return rows.map((row) => {
    const r = nRow(row);
    return {
      messageId: String(r.id),
      chatId: String(r.chat_id),
      mediaUrl: String(r.media_url || ''),
      thumbnailUrl: r.thumbnail_url ? String(r.thumbnail_url) : null,
      width: typeof r.width === 'number' ? r.width : null,
      height: typeof r.height === 'number' ? r.height : null,
      sentAt: Number(r.created_at || 0),
      kind: responseKind,
    };
  });
}

async function bulkPermanentlyDeleteUserMedia({ userId, messageIds }) {
  const raw = Array.isArray(messageIds) ? messageIds : [];
  const ids = [...new Set(raw.map((x) => String(x || '').trim()).filter(Boolean))].slice(0, 80);
  const deleted = [];
  const errors = [];
  for (const messageId of ids) {
    try {
      await permanentlyDeleteUserMedia({ userId, messageId });
      deleted.push(messageId);
    } catch (e) {
      errors.push({ messageId, code: e && e.code ? String(e.code) : 'UNKNOWN' });
    }
  }
  return { deleted, errors };
}

/** Same field shape as drops `mapRow` for imageUrl/videoUrl + createdAt (profile "Shared Media" strip). */
function mapMessageToProfileMediaItem(rowRaw) {
  const row = nRow(rowRaw);
  const isVid = String(row.type || '') === 'video';
  const mediaUrl = String(row.media_url || '').trim();
  const thumb = row.thumbnail_url ? String(row.thumbnail_url).trim() : '';
  return {
    id: `msg-${row.id}`,
    source: 'message',
    imageUrl: isVid ? (thumb || null) : (mediaUrl || null),
    videoUrl: isVid ? (mediaUrl || null) : null,
    text: null,
    createdAt: Number(row.created_at || 0),
  };
}

/**
 * All image/video messages the user sent (any chat), for own profile shared media
 * (complements public Drops, which are separate from chat uploads).
 */
async function listOwnSentMessageMediaForProfile({ userId, limit = 40 } = {}) {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  const lim = Math.min(80, Math.max(1, Number(limit) || 40));
  const rows = await many(
    `SELECT id, type, media_url, thumbnail_url, created_at
       FROM messages
      WHERE sender_id = ?
        AND type IN ('image', 'video')
        AND deleted_at IS NULL
        AND media_url IS NOT NULL
      ORDER BY created_at DESC
      LIMIT ?`,
    [uid, lim]
  );
  return rows.map((row) => mapMessageToProfileMediaItem(row));
}

/**
 * Image/video messages in the 1:1 DM between the viewer and this profile (when it exists),
 * for "Shared Media" on someone else's profile.
 */
async function listDmSharedMediaBetweenUsers({ viewerUserId, peerUserId, limit = 40 } = {}) {
  const a = String(viewerUserId || '').trim();
  const b = String(peerUserId || '').trim();
  if (!a || !b || a === b) return [];
  const [u1, u2] = a < b ? [a, b] : [b, a];
  const pc = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [u1, u2]);
  if (!pc || !pc.chat_id) return [];
  const chatId = String(pc.chat_id);
  if (!(await isMember(a, chatId))) return [];
  const lim = Math.min(80, Math.max(1, Number(limit) || 40));
  const rows = await many(
    `SELECT id, type, media_url, thumbnail_url, created_at
       FROM messages
      WHERE chat_id = ?
        AND type IN ('image', 'video')
        AND deleted_at IS NULL
        AND media_url IS NOT NULL
      ORDER BY created_at DESC
      LIMIT ?`,
    [chatId, lim]
  );
  return rows.map((row) => mapMessageToProfileMediaItem(row));
}

async function permanentlyDeleteUserMedia({ userId, messageId }) {
  const row = nRow(await one('SELECT * FROM messages WHERE id = ? LIMIT 1', [messageId]));
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.sender_id || '').trim() !== String(userId || '').trim()) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const urls = [row.media_url, row.thumbnail_url].filter((u) => typeof u === 'string' && u.trim());
  for (const url of urls) {
    try {
      await r2.deleteObjectByPublicUrl(url);
    } catch (e) {
      console.warn('[storage] media delete from object store failed', e instanceof Error ? e.message : e);
    }
  }
  await q('DELETE FROM messages WHERE id = ?', [messageId]);
  return { ok: true };
}

async function updateVoiceMessageTranscript({ chatId, messageId, userId, voiceTranscript }) {
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(
    await one(`SELECT * FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL`, [
      messageId,
      chatId,
    ])
  );
  if (!row || row.type !== 'voice') {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const tr =
    typeof voiceTranscript === 'string'
      ? voiceTranscript.replace(/\s+/g, ' ').trim().slice(0, 4000)
      : '';
  const meta = {
    status: 'ready',
    stage: 'ready',
    originalTranscript: tr,
    enhancedTranscript: tr,
    source: 'device',
    processedAt: Date.now(),
  };
  await q(
    `UPDATE messages SET voice_transcript = ?, voice_transcript_meta = ? WHERE id = ? AND chat_id = ?`,
    [tr || null, tr ? JSON.stringify(meta) : null, messageId, chatId]
  );
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay, userId);
}

async function setGhostMessagePublic({ chatId, messageId, userId, ghostPublic }) {
  if (!(await isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId])
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const ghostReq =
    typeof row.ghost_requester_id === 'string' && row.ghost_requester_id.trim().length >= 8
      ? row.ghost_requester_id.trim()
      : null;
  const textRow = typeof row.text === 'string' ? row.text : '';
  const isAgentGhost = row.sender_id === GHOST_AGENT_ID;
  const isAgentEddie = row.sender_id === EDDIE_AGENT_ID;
  const isUserAgentRevealCmd =
    row.sender_id === userId && ghostReq === userId && isUserAgentSlashCommandText(textRow);
  if (!isAgentGhost && !isAgentEddie && !isUserAgentRevealCmd) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!ghostReq || ghostReq !== userId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const pub = ghostPublic ? 1 : 0;
  await q(`UPDATE messages SET ghost_public = ? WHERE id = ? AND chat_id = ?`, [pub, messageId, chatId]);
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  return await rowToPayload(updated, overlay, userId);
}

/**
 * Insert a centered-style DM system line (1:1 `private_chats` only). Caller emits sockets if needed.
 * @returns {Promise<string>} new message id
 */
async function insertDmSystemNotice(chatId, text) {
  if (typeof chatId !== 'string' || !chatId.trim()) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const line = typeof text === 'string' ? text.trim().slice(0, 2000) : '';
  if (!line) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const pc = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  if (!pc) {
    const err = new Error('NOT_DM');
    err.code = 'NOT_DM';
    throw err;
  }
  await upsertUser({ userId: CIRCLE_SYSTEM_USER_ID, displayName: 'Circle' });
  const id = newId();
  const createdAt = now();
  const status = 'sent';
  const nfBit = (await dmPrefsService.effectiveDisableSharing(chatId)) ? 1 : 0;
  await q(
    `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, no_forward,
        ghost_requester_id, ghost_public, authored_by_user_id, sender_kind
      ) VALUES (?, ?, ?, 'text', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, NULL, NULL, ?, NULL, 0, NULL, 'system')`,
    [id, chatId, CIRCLE_SYSTEM_USER_ID, line, status, createdAt, nfBit]
  );
  return id;
}

/**
 * Emit `receive_message` only to members who may see this row (private /ghost|/eddie traffic is invisible to others).
 */
async function emitReceiveMessageToChatSockets(io, chatId, messageId) {
  if (!io || !chatId || !messageId) return;
  const row = nRow(await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [messageId, chatId]));
  if (!row) return;
  const overlay = await dmPrefsService.effectiveDisableSharing(chatId);
  try {
    const sockets = await io.in(`chat:${chatId}`).fetchSockets();
    for (const s of sockets) {
      const viewer = typeof s.data?.userId === 'string' ? s.data.userId.trim() : '';
      if (!viewerMaySeeMessageRow(row, viewer)) continue;
      const payload = await rowToPayload(row, overlay, viewer);
      if (payload) s.emit('receive_message', payload);
    }
  } catch (e) {
    console.warn('[emit receive_message]', e instanceof Error ? e.message : e);
  }
}

/**
 * One view per device fingerprint per agent channel post (Eddie / Ghost).
 */
async function recordMessageViews(chatId, viewerUserId, messageIds, deviceFingerprint) {
  const fp = normalizeDeviceFingerprint(deviceFingerprint);
  const viewer =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8
      ? viewerUserId.trim()
      : null;
  if (!viewer) {
    const e = new Error('UNAUTHORIZED');
    e.code = 'UNAUTHORIZED';
    throw e;
  }
  if (!(await isMember(viewer, chatId))) {
    const e = new Error('NOT_MEMBER');
    e.code = 'NOT_MEMBER';
    throw e;
  }

  const ids = [
    ...new Set(
      (Array.isArray(messageIds) ? messageIds : [])
        .map((id) => String(id || '').trim())
        .filter((id) => id.length >= 8)
    ),
  ].slice(0, 40);
  if (!ids.length) return { counts: {} };

  const counts = {};
  const seenAt = now();
  const dmRow = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  const isPrivateDm = Boolean(dmRow);
  for (const messageId of ids) {
    const row = nRow(
      await one(
        `SELECT * FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL LIMIT 1`,
        [messageId, chatId]
      )
    );
    if (!row) continue;
    if (!viewerMaySeeMessageRow(row, viewer)) continue;
    if (isPrivateDm && !isAgentChannelSender(row.sender_id)) continue;

    const ins = await q(
      `INSERT INTO chat_message_views (message_id, device_fingerprint, viewer_user_id, seen_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT (message_id, device_fingerprint) DO NOTHING`,
      [messageId, fp, viewer, seenAt]
    );
    if (Number(ins.rowCount || 0) > 0) {
      await q(`UPDATE messages SET view_count = COALESCE(view_count, 0) + 1 WHERE id = ?`, [messageId]);
    }
    const vcRow = await one(`SELECT view_count FROM messages WHERE id = ? LIMIT 1`, [messageId]);
    counts[messageId] = Math.max(0, Number(vcRow?.view_count || 0));
  }
  return { counts };
}

async function cleanupExpiredMessages({ nowMs = Date.now(), retentionMs = MESSAGE_RETENTION_MS } = {}) {
  const cutoff = Math.max(0, Number(nowMs) - Math.max(1, Number(retentionMs)));
  const rows = await many(
    `SELECT id, media_url, thumbnail_url
       FROM messages
      WHERE created_at < ?`,
    [cutoff]
  );
  if (!rows.length) {
    return { deletedMessages: 0, deletedMediaObjects: 0 };
  }
  let deletedMediaObjects = 0;
  for (const row of rows) {
    const urls = [row.media_url, row.thumbnail_url].filter((u) => typeof u === 'string' && u.trim());
    for (const url of urls) {
      try {
        const deleted = await r2.deleteObjectByPublicUrl(url);
        if (deleted) deletedMediaObjects += 1;
      } catch {
        // Continue cleanup even if object removal fails for specific keys.
      }
    }
  }
  const result = await q('DELETE FROM messages WHERE created_at < ?', [cutoff]);
  return {
    deletedMessages: Number(result.rowCount || 0),
    deletedMediaObjects,
  };
}

/**
 * Approximate "who has seen this message" for circle/group chats: members whose read cursor
 * is at or after the message `created_at`. Only the message author may request this.
 */
async function getMessageReadSummary(chatId, messageId, viewerUserId) {
  const view =
    typeof viewerUserId === 'string' && viewerUserId.trim().length >= 8 ? viewerUserId.trim() : null;
  if (!view) {
    const e = new Error('UNAUTHORIZED');
    e.code = 'UNAUTHORIZED';
    throw e;
  }
  if (!(await isMember(view, chatId))) {
    const e = new Error('FORBIDDEN');
    e.code = 'FORBIDDEN';
    throw e;
  }
  const dm = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  if (dm) {
    const e = new Error('NOT_GROUP_CHAT');
    e.code = 'NOT_GROUP_CHAT';
    throw e;
  }
  const msg = nRow(
    await one(
      `SELECT id, sender_id, created_at FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL LIMIT 1`,
      [messageId, chatId]
    )
  );
  if (!msg) return null;
  if (String(msg.sender_id || '').trim() !== view) {
    const e = new Error('NOT_SENDER');
    e.code = 'NOT_SENDER';
    throw e;
  }
  const created = Number(msg.created_at) || 0;
  const sid = String(msg.sender_id || '').trim();
  const rows = await many(
    `SELECT cm.user_id AS user_id, u.display_name AS display_name, u.avatar_url AS avatar_url
     FROM chat_members cm
     INNER JOIN users u ON u.id = cm.user_id
     WHERE cm.chat_id = ?
       AND cm.user_id != ?
       AND COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at, 0) >= ?`,
    [chatId, sid, created]
  );
  return {
    messageId: String(msg.id),
    readers: rows.map((r) => ({
      userId: String(r.user_id || '').trim(),
      displayName: String(r.display_name || '').trim() || 'Member',
      avatarUrl: r.avatar_url ? String(r.avatar_url).trim() : null,
    })),
  };
}

module.exports = {
  DEFAULT_CHAT_ID,
  ensureDefaultChat,
  addMember,
  bootstrapSession,
  isMember,
  markChatRead,
  getDmPeerLastReadAt,
  listMessages,
  listThreadReplies,
  recordMessageViews,
  createMessage,
  createPollMessage,
  votePoll,
  rowToPayload,
  viewerMaySeeMessageRow,
  deleteMessageForEveryone,
  hideMessageForUsers,
  listChatMembers,
  recallDeletedMessage,
  editMessageText,
  RECALL_WINDOW_MS,
  moderateDeleteByGhost,
  setGhostMessagePublic,
  updateVoiceMessageTranscript,
  emitReceiveMessageToChatSockets,
  insertDmSystemNotice,
  listUserSentMedia,
  listOwnSentMessageMediaForProfile,
  listDmSharedMediaBetweenUsers,
  summarizeUserStorageInChat,
  permanentlyDeleteUserMedia,
  bulkPermanentlyDeleteUserMedia,
  cleanupExpiredMessages,
  MESSAGE_RETENTION_MS,
  getMessageReadSummary,
  maybeFinalizeDiscussionPollAfterVote,
  openDiscussionSession,
  isDiscussionSessionActive,
  listActiveDiscussionSessions,
  formatDiscussionTimeLeft,
  getDiscussionSessionForRoot,
  closeDiscussionSession,
  insertDiscussionProposal,
};
