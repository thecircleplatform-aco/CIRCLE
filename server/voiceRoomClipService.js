'use strict';

const crypto = require('crypto');
const { one, many, q } = require('./db');
const voiceTranscriptionService = require('./voiceTranscriptionService');

/** @type {Map<string, Promise<void>>} */
const inflightByClip = new Map();

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function mapClipRow(r) {
  const meta = voiceTranscriptionService.parseVoiceTranscriptMeta(r.voice_transcript_meta);
  const display = voiceTranscriptionService.displayTranscriptFromMeta(meta, r.voice_transcript);
  return {
    id: String(r.id),
    roomId: String(r.room_id),
    chatId: r.chat_id ? String(r.chat_id) : null,
    circleId: r.circle_id ? String(r.circle_id) : null,
    createdBy: String(r.created_by),
    title: r.title ? String(r.title) : null,
    mediaUrl: String(r.media_url),
    mimeType: String(r.mime_type || 'audio/webm'),
    durationMs: r.duration_ms != null ? Number(r.duration_ms) : null,
    clipStartMs: r.clip_start_ms != null ? Number(r.clip_start_ms) : null,
    clipEndMs: r.clip_end_ms != null ? Number(r.clip_end_ms) : null,
    voiceTranscript: display || null,
    voiceTranscriptMeta: meta || null,
    createdAt: Number(r.created_at),
  };
}

async function assertCanAccessRoom(userId, roomId) {
  const room = await one(
    `SELECT id, chat_id, circle_id, host_user_id, ended_at FROM voice_rooms WHERE id = ? LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const participant = await one(
    `SELECT 1 AS ok FROM voice_room_participants
     WHERE room_id = ? AND user_id = ?
     LIMIT 1`,
    [roomId, userId]
  );
  const member = room.chat_id
    ? await one(`SELECT 1 AS ok FROM chat_members WHERE chat_id = ? AND user_id = ? LIMIT 1`, [
        room.chat_id,
        userId,
      ])
    : null;
  if (!participant && !member && room.host_user_id !== userId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  return room;
}

async function createVoiceRoomClip({
  roomId,
  userId,
  mediaUrl,
  mimeType,
  durationMs,
  title,
  clipStartMs,
  clipEndMs,
  autoTranscribe = true,
}) {
  const room = await assertCanAccessRoom(userId, roomId);
  const url = String(mediaUrl || '').trim().slice(0, 2048);
  if (!url.startsWith('http')) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const mime = String(mimeType || 'audio/webm').split(';')[0].trim().slice(0, 96);
  const id = newId();
  const createdAt = now();
  const dur =
    typeof durationMs === 'number' && Number.isFinite(durationMs)
      ? Math.max(0, Math.min(600_000, Math.round(durationMs)))
      : null;

  await q(
    `INSERT INTO voice_room_clips (
      id, room_id, chat_id, circle_id, created_by, title, media_url, mime_type,
      duration_ms, clip_start_ms, clip_end_ms, voice_transcript, voice_transcript_meta, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
    [
      id,
      roomId,
      room.chat_id || null,
      room.circle_id || null,
      userId,
      title ? String(title).trim().slice(0, 120) : null,
      url,
      mime,
      dur,
      clipStartMs != null ? Math.max(0, Math.round(Number(clipStartMs))) : null,
      clipEndMs != null ? Math.max(0, Math.round(Number(clipEndMs))) : null,
      createdAt,
    ]
  );

  const row = await one(`SELECT * FROM voice_room_clips WHERE id = ?`, [id]);
  const clip = mapClipRow(row);

  if (autoTranscribe) {
    scheduleClipTranscription({ clipId: id, userId });
  }

  return clip;
}

async function listVoiceRoomClips({ roomId, userId, limit = 40 }) {
  await assertCanAccessRoom(userId, roomId);
  const rows = await many(
    `SELECT * FROM voice_room_clips WHERE room_id = ? ORDER BY created_at DESC LIMIT ?`,
    [roomId, Math.min(80, Math.max(1, limit))]
  );
  return rows.map(mapClipRow);
}

async function getVoiceRoomClip({ clipId, userId }) {
  const row = await one(`SELECT * FROM voice_room_clips WHERE id = ? LIMIT 1`, [clipId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await assertCanAccessRoom(userId, row.room_id);
  return mapClipRow(row);
}

async function updateClipMeta(clipId, partial) {
  const row = await one(`SELECT voice_transcript_meta FROM voice_room_clips WHERE id = ?`, [clipId]);
  const prev = voiceTranscriptionService.parseVoiceTranscriptMeta(row?.voice_transcript_meta) || {
    status: 'queued',
    stage: 'queued',
  };
  const next = { ...prev, ...partial, processedAt: Date.now() };
  await q(`UPDATE voice_room_clips SET voice_transcript_meta = ? WHERE id = ?`, [
    JSON.stringify(next),
    clipId,
  ]);
  return next;
}

async function saveClipTranscript(clipId, meta, displayTranscript) {
  const tr = String(displayTranscript || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);
  await q(
    `UPDATE voice_room_clips SET voice_transcript = ?, voice_transcript_meta = ? WHERE id = ?`,
    [tr || null, JSON.stringify(meta), clipId]
  );
}

async function processClipTranscription({ clipId, userId, clientTranscript, enhance, targetLang, summarize }) {
  const row = await one(`SELECT * FROM voice_room_clips WHERE id = ?`, [clipId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await assertCanAccessRoom(userId, row.room_id);

  const prefs = await voiceTranscriptionService.getVoiceTranscriptionPrefs(userId);
  const doEnhance = enhance !== false && prefs.aiEnhanceEnabled;

  await updateClipMeta(clipId, { status: 'transcribing', stage: 'transcribing', error: null });

  try {
    const { meta, displayTranscript } = await voiceTranscriptionService.runTranscriptionPipeline({
      clientTranscript,
      enhance: doEnhance,
      targetLang: targetLang || prefs.preferredLang,
      summarize,
      durationMs: Number(row.duration_ms || 0),
      showAiBadge: prefs.showAiBadge,
      fetchMedia: () => voiceTranscriptionService.fetchMediaBase64ForClipRow(row),
      onStage: (partial) => updateClipMeta(clipId, partial),
    });
    await saveClipTranscript(clipId, meta, displayTranscript);
    return meta;
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'transcription_failed';
    await updateClipMeta(clipId, { status: 'failed', stage: 'failed', error: msg.slice(0, 200) });
    throw e;
  }
}

function scheduleClipTranscription(opts) {
  const key = opts.clipId;
  if (inflightByClip.has(key)) return inflightByClip.get(key);
  const job = (async () => {
    try {
      const prefs = await voiceTranscriptionService.getVoiceTranscriptionPrefs(opts.userId);
      await updateClipMeta(opts.clipId, {
        status: 'queued',
        stage: 'queued',
        showAiBadge: prefs.showAiBadge,
      });
      await processClipTranscription({
        clipId: opts.clipId,
        userId: opts.userId,
        enhance: prefs.aiEnhanceEnabled,
        summarize: true,
      });
    } catch (e) {
      console.warn('[voice-room-clip transcription]', opts.clipId, e instanceof Error ? e.message : e);
    } finally {
      inflightByClip.delete(key);
    }
  })();
  inflightByClip.set(key, job);
  return job;
}

async function deleteClipTranscript({ clipId, userId }) {
  const row = await one(`SELECT room_id, created_by FROM voice_room_clips WHERE id = ?`, [clipId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await assertCanAccessRoom(userId, row.room_id);
  if (row.created_by !== userId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(
    `UPDATE voice_room_clips SET voice_transcript = NULL, voice_transcript_meta = NULL WHERE id = ?`,
    [clipId]
  );
}

async function translateClipTranscript({ clipId, userId, targetLang }) {
  const row = await one(`SELECT * FROM voice_room_clips WHERE id = ?`, [clipId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  await assertCanAccessRoom(userId, row.room_id);
  const meta = voiceTranscriptionService.parseVoiceTranscriptMeta(row.voice_transcript_meta);
  const source =
    voiceTranscriptionService.displayTranscriptFromMeta(meta, row.voice_transcript) || '';
  if (!source) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const translateService = require('./translateService');
  const { translatedText, detectedSourceLanguage } = await translateService.translateText({
    text: source,
    targetLang,
  });
  const next = {
    ...(meta || { status: 'ready', stage: 'ready' }),
    translations: {
      ...(meta?.translations || {}),
      [targetLang]: String(translatedText || '').trim().slice(0, 4000),
    },
    detectedLanguage: meta?.detectedLanguage || detectedSourceLanguage || null,
    status: 'ready',
    stage: 'ready',
    processedAt: Date.now(),
  };
  await q(`UPDATE voice_room_clips SET voice_transcript_meta = ? WHERE id = ?`, [
    JSON.stringify(next),
    clipId,
  ]);
  return next;
}

module.exports = {
  createVoiceRoomClip,
  listVoiceRoomClips,
  getVoiceRoomClip,
  processClipTranscription,
  scheduleClipTranscription,
  deleteClipTranscript,
  translateClipTranscript,
};
