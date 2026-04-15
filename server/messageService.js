const crypto = require('crypto');
const { one, many, q } = require('./db');
const r2 = require('./r2Presign');

const DEFAULT_CHAT_ID = 'circle-main';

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
  return o;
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
  return r.rowCount > 0;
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

function formatVoiceDurationMs(durationMs) {
  const sec = Math.max(0, Math.round((durationMs || 0) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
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
    const thumb = r.thumbnail_url || r.media_url;
    return {
      messageId,
      senderId,
      kind: 'image',
      previewText: 'Photo',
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
    return {
      messageId,
      senderId,
      kind: 'video',
      previewText: 'Video',
      videoDurationLabel: formatVoiceDurationMs(r.duration_ms),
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

async function resolveReplyForInsert(chatId, replyToMessageIdRaw) {
  const raw =
    typeof replyToMessageIdRaw === 'string' ? replyToMessageIdRaw.trim().slice(0, 64) : '';
  if (!raw) {
    return { reply_to_message_id: null, reply_to_snapshot: null };
  }
  const parent = nRow(
    await one('SELECT * FROM messages WHERE id = ? AND chat_id = ?', [raw, chatId])
  );
  if (!parent) {
    return {
      reply_to_message_id: raw,
      reply_to_snapshot: JSON.stringify({
        messageId: raw,
        kind: 'text',
        previewText: 'Original message unavailable',
      }),
    };
  }
  return {
    reply_to_message_id: raw,
    reply_to_snapshot: JSON.stringify(await buildReplySnapshotFromRow(parent)),
  };
}

function parseReplyFields(row) {
  if (!row.reply_to_snapshot) return {};
  try {
    const o = JSON.parse(row.reply_to_snapshot);
    if (o && typeof o.messageId === 'string') return { replyTo: o };
  } catch (_) {
    /* ignore */
  }
  return {};
}

const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;
const MESSAGE_RETENTION_MS = 60 * 24 * 60 * 60 * 1000;

async function tombstonePayload(row) {
  const r = nRow(row);
  const replyPart = parseReplyFields(r);
  const senderProfile = await senderProfileForUser(r.sender_id);
  return {
    id: r.id,
    sentAt: r.created_at,
    senderId: r.sender_id,
    status: r.status,
    kind: 'deleted',
    text: 'This message was deleted',
    deletedForEveryone: true,
    ...(senderProfile?.senderDisplayName ? { senderDisplayName: senderProfile.senderDisplayName } : {}),
    ...(senderProfile?.senderAvatarUrl ? { senderAvatarUrl: senderProfile.senderAvatarUrl } : {}),
    ...replyPart,
  };
}

async function rowToPayload(row) {
  const r = nRow(row);
  if (r.deleted_at != null && r.deleted_at > 0) {
    return tombstonePayload(r);
  }
  const replyPart = parseReplyFields(r);
  const senderProfile = await senderProfileForUser(r.sender_id);
  const base = {
    id: r.id,
    sentAt: r.created_at,
    senderId: r.sender_id,
    status: r.status,
    ...(senderProfile?.senderDisplayName ? { senderDisplayName: senderProfile.senderDisplayName } : {}),
    ...(senderProfile?.senderAvatarUrl ? { senderAvatarUrl: senderProfile.senderAvatarUrl } : {}),
    ...replyPart,
  };
  if (r.client_upload_id) {
    base.clientUploadId = r.client_upload_id;
  }
  if (r.type === 'text') {
    const poll = await pollForMessageId(r.id);
    if (poll) {
      return { ...base, kind: 'poll', poll };
    }
    return { ...base, kind: 'text', text: r.text || '' };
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
    if (typeof r.voice_transcript === 'string' && r.voice_transcript.trim()) {
      out.voiceTranscript = r.voice_transcript.trim();
    }
    return out;
  }
  if (r.type === 'image') {
    return {
      ...base,
      kind: 'image',
      mediaUrl: r.media_url,
      thumbnailUrl: r.thumbnail_url || undefined,
      width: r.width ?? undefined,
      height: r.height ?? undefined,
    };
  }
  if (r.type === 'video') {
    const out = {
      ...base,
      kind: 'video',
      mediaUrl: r.media_url,
      mimeType: r.mime_type || 'video/mp4',
      width: r.width ?? undefined,
      height: r.height ?? undefined,
    };
    if (typeof r.duration_ms === 'number' && Number.isFinite(r.duration_ms)) {
      out.durationMs = r.duration_ms;
    }
    return out;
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
      client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot
    ) VALUES (?, ?, ?, 'text', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'sent', ?, NULL, NULL)`,
    [messageId, chatId, creatorId, `poll:${cleanQuestion}`, createdAt]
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
  return rowToPayload(nRow(row));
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
  const payload = await rowToPayload(nRow(row));
  if (payload && payload.kind === 'poll' && payload.poll) {
    payload.poll.myOptionId = optionId;
  }
  return payload;
}

async function listMessages(chatId, { limit = 80, before } = {}) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 80));
  if (before) {
    const beforeRow = nRow(
      await one('SELECT created_at FROM messages WHERE id = ? AND chat_id = ?', [before, chatId])
    );
    if (!beforeRow) return [];
    const rows = await many(
      `SELECT * FROM messages WHERE chat_id = ? AND created_at < ?
       ORDER BY created_at DESC LIMIT ?`,
      [chatId, beforeRow.created_at, lim]
    );
    const ordered = rows.reverse().map(nRow);
    const payloads = await Promise.all(ordered.map((r) => rowToPayload(r)));
    return payloads.filter(Boolean);
  }
  const rows = await many(
    `SELECT * FROM messages WHERE chat_id = ?
     ORDER BY created_at DESC LIMIT ?`,
    [chatId, lim]
  );
  const ordered = rows.reverse().map(nRow);
  const payloads = await Promise.all(ordered.map((r) => rowToPayload(r)));
  return payloads.filter(Boolean);
}

async function createMessage({ chatId, senderId, body }) {
  if (!(await isMember(senderId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }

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
    if (dup) return rowToPayload(dup);
  }

  const id = newId();
  const createdAt = now();
  const status = 'sent';
  const rf = await resolveReplyForInsert(chatId, body.replyToMessageId);

  if (type === 'text') {
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
    if (!text) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot
      ) VALUES (?, ?, ?, 'text', ?, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?)`,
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
      ]
    );
    return rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])));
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
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot
      ) VALUES (?, ?, ?, 'voice', NULL, ?, NULL, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`,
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
      ]
    );
    return rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])));
  }

  if (type === 'image') {
    const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
    if (!mediaUrl) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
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
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot
      ) VALUES (?, ?, ?, 'image', NULL, ?, ?, NULL, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
      [
        id,
        chatId,
        senderId,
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
      ]
    );
    return rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])));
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

    await q(
      `INSERT INTO messages (
        id, chat_id, sender_id, type, text, media_url, thumbnail_url,
        duration_ms, mime_type, width, height, inline_audio_base64, voice_transcript,
        client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot
      ) VALUES (?, ?, ?, 'video', NULL, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)`,
      [
        id,
        chatId,
        senderId,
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
      ]
    );
    return rowToPayload(nRow(await one('SELECT * FROM messages WHERE id = ?', [id])));
  }

  const err = new Error('BAD_REQUEST');
  err.code = 'BAD_REQUEST';
  throw err;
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
  if (row.sender_id !== userId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (row.deleted_at != null && row.deleted_at > 0) {
    return rowToPayload(row);
  }
  const age = now() - row.created_at;
  if (age > TWENTY_FOUR_H_MS) {
    const err = new Error('DELETE_EXPIRED');
    err.code = 'DELETE_EXPIRED';
    throw err;
  }
  const deletedAt = now();
  await q(
    `UPDATE messages SET
      deleted_at = ?,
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
    [deletedAt, messageId, chatId]
  );
  const updated = nRow(await one('SELECT * FROM messages WHERE id = ?', [messageId]));
  return rowToPayload(updated);
}

async function listUserSentMedia({ userId, kind = 'image', limit = 100 }) {
  const mediaType = kind === 'video' ? 'video' : 'image';
  const lim = Math.min(200, Math.max(1, Number(limit) || 100));
  const rows = await many(
    `SELECT id, chat_id, media_url, thumbnail_url, width, height, created_at
       FROM messages
      WHERE sender_id = ?
        AND type = ?
        AND deleted_at IS NULL
        AND media_url IS NOT NULL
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
      kind: mediaType,
    };
  });
}

async function permanentlyDeleteUserMedia({ userId, messageId }) {
  const row = nRow(await one('SELECT * FROM messages WHERE id = ? LIMIT 1', [messageId]));
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (row.sender_id !== userId) {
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

module.exports = {
  DEFAULT_CHAT_ID,
  ensureDefaultChat,
  addMember,
  bootstrapSession,
  isMember,
  markChatRead,
  listMessages,
  createMessage,
  createPollMessage,
  votePoll,
  rowToPayload,
  deleteMessageForEveryone,
  listUserSentMedia,
  permanentlyDeleteUserMedia,
  cleanupExpiredMessages,
  MESSAGE_RETENTION_MS,
};
