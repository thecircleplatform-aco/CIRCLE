'use strict';

const { one, many, q } = require('./db');
const messageService = require('./messageService');
const translateService = require('./translateService');
const { getServerEnv } = require('./envConfig');

const MAX_TRANSCRIPT_CHARS = 4000;
const MAX_AUDIO_B64 = 3_200_000;
const MAX_FETCH_BYTES = 12 * 1024 * 1024;
const MAX_SUMMARY_DURATION_MS = 120_000;

/** @type {Map<string, Promise<void>>} */
const inflightByMessage = new Map();

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function stripDataUrl(base64Maybe) {
  const s = String(base64Maybe || '').trim();
  if (!s) return '';
  const m = s.match(/^data:[^;]+;base64,(.+)$/i);
  return (m ? m[1] : s).replace(/\s+/g, '');
}

function coerceAudioMime(mime) {
  const m = String(mime ?? '')
    .trim()
    .toLowerCase()
    .split(';')[0];
  if (
    m === 'audio/webm' ||
    m === 'audio/mp4' ||
    m === 'audio/m4a' ||
    m === 'audio/aac' ||
    m === 'audio/x-m4a' ||
    m === 'audio/wav' ||
    m === 'audio/mpeg' ||
    m === 'audio/mp3' ||
    m === 'audio/ogg'
  ) {
    return m === 'audio/mp3' ? 'audio/mpeg' : m;
  }
  return 'audio/webm';
}

function coerceVideoMime(mime) {
  const m = String(mime ?? '')
    .trim()
    .toLowerCase()
    .split(';')[0];
  if (
    m === 'video/mp4' ||
    m === 'video/webm' ||
    m === 'video/quicktime' ||
    m === 'video/x-m4v' ||
    m === 'video/mpeg'
  ) {
    return m;
  }
  return 'video/mp4';
}

const TRANSCRIBABLE_MESSAGE_TYPES = new Set(['voice', 'video']);

function stripMarkdownFences(s) {
  let t = String(s).replace(/^\uFEFF/, '').trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) return fence[1].trim();
  return t;
}

function compactText(raw, max = MAX_TRANSCRIPT_CHARS) {
  const t = String(raw || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return '';
  return t.slice(0, max);
}

/**
 * @typedef {'queued'|'transcribing'|'enhancing'|'translating'|'ready'|'failed'} VoiceTranscriptStage
 * @typedef {{
 *   status: VoiceTranscriptStage;
 *   stage: VoiceTranscriptStage;
 *   detectedLanguage?: string | null;
 *   originalTranscript?: string;
 *   enhancedTranscript?: string;
 *   translations?: Record<string, string>;
 *   summary?: string | null;
 *   keyPoints?: string[];
 *   highlights?: Array<{ text: string; startMs?: number; endMs?: number }>;
 *   error?: string | null;
 *   processedAt?: number;
 *   source?: 'device' | 'server';
 *   showAiBadge?: boolean;
 * }} VoiceTranscriptMeta
 */

/** @param {unknown} raw */
function parseVoiceTranscriptMeta(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const o = JSON.parse(raw);
    if (!o || typeof o !== 'object') return null;
    return /** @type {VoiceTranscriptMeta} */ (o);
  } catch {
    return null;
  }
}

/** @param {VoiceTranscriptMeta | null | undefined} meta */
function displayTranscriptFromMeta(meta, voiceTranscriptRow) {
  const row = compactText(voiceTranscriptRow);
  if (!meta) return row;
  const enhanced = compactText(meta.enhancedTranscript);
  const original = compactText(meta.originalTranscript);
  if (meta.status === 'ready' && enhanced) return enhanced;
  if (original) return original;
  return row;
}

/** @param {VoiceTranscriptMeta} meta */
async function saveVoiceTranscriptMeta({ chatId, messageId, meta, displayTranscript }) {
  const tr = compactText(displayTranscript);
  await q(
    `UPDATE messages SET voice_transcript = ?, voice_transcript_meta = ? WHERE id = ? AND chat_id = ?`,
    [tr || null, JSON.stringify(meta), messageId, chatId]
  );
}

async function fetchUrlAsBase64(url, mimeHint, coerceMime) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      const err = new Error(`media_fetch_${res.status}`);
      err.code = 'UPSTREAM';
      throw err;
    }
    const len = Number(res.headers.get('content-length') || 0);
    if (len > MAX_FETCH_BYTES) {
      const err = new Error('media_too_large');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_FETCH_BYTES) {
      const err = new Error('media_too_large');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const b64 = buf.toString('base64');
    if (b64.length > MAX_AUDIO_B64) {
      const err = new Error('media_too_large');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    const mimeType = coerceMime(res.headers.get('content-type') || mimeHint);
    return { mediaBase64: b64, mimeType };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchMediaBase64ForMessageRow(row) {
  const msgType = String(row.type || 'voice');
  const inline = stripDataUrl(row.inline_audio_base64);
  if (inline && msgType === 'voice') {
    if (inline.length > MAX_AUDIO_B64) {
      const err = new Error('media_too_large');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    return {
      mediaBase64: inline,
      mimeType: coerceAudioMime(row.mime_type),
      mediaKind: 'audio',
    };
  }
  const url = typeof row.media_url === 'string' ? row.media_url.trim() : '';
  if (!url) {
    const err = new Error('no_media_source');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const isVideo = msgType === 'video';
  const fetched = await fetchUrlAsBase64(
    url,
    row.mime_type,
    isVideo ? coerceVideoMime : coerceAudioMime
  );
  return {
    ...fetched,
    mediaKind: isVideo ? 'video' : 'audio',
  };
}

async function fetchMediaBase64ForClipRow(row) {
  const url = typeof row.media_url === 'string' ? row.media_url.trim() : '';
  if (!url) {
    const err = new Error('no_media_source');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const mimeHint = row.mime_type;
  const mime = String(mimeHint || '').toLowerCase();
  const isVideo = mime.startsWith('video/');
  const fetched = await fetchUrlAsBase64(url, mimeHint, isVideo ? coerceVideoMime : coerceAudioMime);
  return { ...fetched, mediaKind: isVideo ? 'video' : 'audio' };
}

function extractTextFromGeminiResponse(data) {
  try {
    const cands = data?.candidates;
    if (!Array.isArray(cands) || !cands[0]) return null;
    const parts = cands[0]?.content?.parts;
    if (!Array.isArray(parts)) return null;
    const texts = parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean);
    const out = texts.join('').trim();
    return out.length ? out : null;
  } catch {
    return null;
  }
}

async function geminiGenerate({ systemInstruction, userParts, maxOutputTokens = 2048, temperature = 0.15 }) {
  const env = getServerEnv();
  const key = env.gemini.apiKey;
  if (!key) {
    const err = new Error('gemini_disabled');
    err.code = 'GEMINI_DISABLED';
    throw err;
  }
  const model = env.gemini.model || 'gemini-2.0-flash';
  const timeoutMs =
    typeof env.gemini.timeoutMs === 'number' && env.gemini.timeoutMs > 5000
      ? Math.min(env.gemini.timeoutMs, 120_000)
      : 60_000;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: userParts }],
        generationConfig: { maxOutputTokens, temperature },
      }),
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg =
        typeof data?.error?.message === 'string' ? data.error.message : `Gemini HTTP ${res.status}`;
      throw new Error(msg.slice(0, 400));
    }
    const text = extractTextFromGeminiResponse(data);
    if (!text) throw new Error('empty_model_output');
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Multilingual raw transcription via Gemini (audio or video with speech).
 * @param {{ mediaBase64: string; mimeType: string; mediaKind?: 'audio'|'video' }} input
 */
async function geminiRawTranscribe(input) {
  const mediaKind = input.mediaKind === 'video' ? 'video' : 'audio';
  const mimeType =
    mediaKind === 'video' ? coerceVideoMime(input.mimeType) : coerceAudioMime(input.mimeType);
  const systemInstruction =
    'You are a multilingual speech-to-text engine for the Circle chat app. ' +
    'Transcribe spoken audio faithfully in the speaker language(s). ' +
    (mediaKind === 'video'
      ? 'The input may be a video file — transcribe only the spoken audio track, ignore visuals. '
      : '') +
    'Support mixed-language speech, slang, fast speech, and emotional tone. ' +
    'Return ONLY valid JSON with keys: "originalTranscript" (string), "detectedLanguage" (BCP-47 short code or null). ' +
    'Do not translate. Do not add commentary. Preserve meaning including fillers when they matter.';

  const userParts = [
    {
      text:
        mediaKind === 'video'
          ? 'Transcribe speech from this video clip. JSON only. Include punctuation. For code-switching, keep each phrase in its spoken language.'
          : 'Transcribe this audio. JSON only. Include punctuation. For code-switching, keep each phrase in its spoken language.',
    },
    {
      inline_data: {
        mime_type: mimeType,
        data: input.mediaBase64,
      },
    },
  ];

  const raw = await geminiGenerate({ systemInstruction, userParts, maxOutputTokens: 2048 });
  const parsed = (() => {
    try {
      return JSON.parse(stripMarkdownFences(raw));
    } catch {
      return { originalTranscript: raw, detectedLanguage: null };
    }
  })();
  return {
    originalTranscript: compactText(parsed.originalTranscript || parsed.transcript || raw),
    detectedLanguage:
      parsed.detectedLanguage != null && String(parsed.detectedLanguage).trim()
        ? String(parsed.detectedLanguage).trim().slice(0, 16)
        : null,
  };
}

async function deepSeekEnhanceTranscript({ originalTranscript, detectedLanguage }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) return originalTranscript;

  const model = ds.companionModel || 'deepseek-chat';
  const systemPrompt =
    'You improve voice message transcripts for readability in a chat app. ' +
    'Fix grammar, false starts, and broken sentences while preserving meaning, emotion, tone, personality, and casual style. ' +
    'Do NOT make formal or robotic. Do NOT change language. ' +
    'Return ONLY JSON: {"enhancedTranscript":"..."}';

  const userPrompt = [
    detectedLanguage ? `Detected language: ${detectedLanguage}` : '',
    'Raw transcript:',
    originalTranscript,
  ]
    .filter(Boolean)
    .join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
  try {
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    const textBody = await res.text();
    let data = {};
    try {
      data = textBody.trim() ? JSON.parse(textBody) : {};
    } catch {
      return originalTranscript;
    }
    if (!res.ok) return originalTranscript;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return originalTranscript;
    try {
      const o = JSON.parse(stripMarkdownFences(content));
      const enhanced = compactText(o.enhancedTranscript || o.transcript);
      return enhanced || originalTranscript;
    } catch {
      return compactText(content) || originalTranscript;
    }
  } catch {
    return originalTranscript;
  } finally {
    clearTimeout(timer);
  }
}

async function deepSeekSummarizeTranscript({ transcript, durationMs }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) return null;

  const model = ds.companionModel || 'deepseek-chat';
  const systemPrompt =
    'Summarize a voice message transcript for quick scanning. Return ONLY JSON: ' +
    '{"summary":"1-2 sentences","keyPoints":["..."],"highlights":[{"text":"short quote","startMs":0,"endMs":0}]} ' +
    'Use startMs/endMs as rough estimates when unknown (0 is ok). Max 5 key points.';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
  try {
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.25,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `DurationMs: ${durationMs}\n\nTranscript:\n${transcript.slice(0, 6000)}`,
          },
        ],
      }),
    });
    const textBody = await res.text();
    let data = {};
    try {
      data = textBody.trim() ? JSON.parse(textBody) : {};
    } catch {
      return null;
    }
    if (!res.ok) return null;
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return null;
    try {
      return JSON.parse(stripMarkdownFences(content));
    } catch {
      return { summary: compactText(content, 600), keyPoints: [], highlights: [] };
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getUserVoicePrefs(userId) {
  const row = await one(
    `SELECT voice_auto_transcribe_enabled, voice_ai_enhance_enabled, voice_show_ai_badge, translation_lang
     FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  return {
    autoTranscribeEnabled: Number(row?.voice_auto_transcribe_enabled ?? 1) === 1,
    aiEnhanceEnabled: Number(row?.voice_ai_enhance_enabled ?? 1) === 1,
    showAiBadge: Number(row?.voice_show_ai_badge ?? 1) === 1,
    preferredLang: String(row?.translation_lang || 'en').trim() || 'en',
  };
}

async function updateMessageStage(chatId, messageId, partial) {
  const row = await one(`SELECT voice_transcript_meta FROM messages WHERE id = ? AND chat_id = ?`, [
    messageId,
    chatId,
  ]);
  const prev = parseVoiceTranscriptMeta(row?.voice_transcript_meta) || {
    status: 'queued',
    stage: 'queued',
  };
  const next = { ...prev, ...partial, processedAt: Date.now() };
  await q(`UPDATE messages SET voice_transcript_meta = ? WHERE id = ? AND chat_id = ?`, [
    JSON.stringify(next),
    messageId,
    chatId,
  ]);
  return next;
}

/**
 * Shared STT → enhance → translate → optional summary pipeline.
 * @param {{
 *   clientTranscript?: string | null;
 *   enhance?: boolean;
 *   targetLang?: string | null;
 *   summarize?: boolean;
 *   durationMs?: number;
 *   showAiBadge?: boolean;
 *   fetchMedia: () => Promise<{ mediaBase64: string; mimeType: string; mediaKind?: string }>;
 *   onStage?: (partial: VoiceTranscriptMeta) => Promise<void>;
 * }} opts
 */
async function runTranscriptionPipeline(opts) {
  const prefs = {
    aiEnhanceEnabled: opts.enhance !== false,
    showAiBadge: opts.showAiBadge !== false,
    preferredLang: opts.targetLang || 'en',
  };
  const enhance = opts.enhance !== false;

  let originalTranscript = compactText(opts.clientTranscript);
  let detectedLanguage = null;
  let source = originalTranscript ? 'device' : 'server';

  if (!originalTranscript) {
    const media = await opts.fetchMedia();
    const raw = await geminiRawTranscribe({
      mediaBase64: media.mediaBase64,
      mimeType: media.mimeType,
      mediaKind: media.mediaKind === 'video' ? 'video' : 'audio',
    });
    originalTranscript = raw.originalTranscript;
    detectedLanguage = raw.detectedLanguage;
    source = 'server';
  }

  if (!originalTranscript) {
    const failed = {
      status: 'failed',
      stage: 'failed',
      error: 'no_speech_detected',
      originalTranscript: '',
      processedAt: Date.now(),
    };
    if (opts.onStage) await opts.onStage(failed);
    const err = new Error('no_speech_detected');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  if (opts.onStage) {
    await opts.onStage({ status: 'enhancing', stage: 'enhancing', error: null });
  }

  /** @type {VoiceTranscriptMeta} */
  let meta = {
    status: 'enhancing',
    stage: 'enhancing',
    originalTranscript,
    detectedLanguage,
    source,
    showAiBadge: prefs.showAiBadge,
    translations: {},
  };

  let enhancedTranscript = originalTranscript;
  if (enhance) {
    enhancedTranscript = await deepSeekEnhanceTranscript({ originalTranscript, detectedLanguage });
    meta.enhancedTranscript = enhancedTranscript;
  } else {
    meta.enhancedTranscript = originalTranscript;
  }

  const targetLang = opts.targetLang || prefs.preferredLang;
  if (targetLang && targetLang.length >= 2) {
    if (opts.onStage) await opts.onStage({ ...meta, status: 'translating', stage: 'translating' });
    try {
      const { translatedText } = await translateService.translateText({
        text: enhancedTranscript,
        targetLang,
      });
      meta.translations = { ...(meta.translations || {}), [targetLang]: compactText(translatedText) };
    } catch {
      /* optional */
    }
  }

  const durationMs = Number(opts.durationMs || 0);
  if (opts.summarize && durationMs >= 15_000) {
    const sum = await deepSeekSummarizeTranscript({ transcript: enhancedTranscript, durationMs });
    if (sum) {
      meta.summary = compactText(sum.summary, 800) || null;
      meta.keyPoints = Array.isArray(sum.keyPoints)
        ? sum.keyPoints.map((p) => compactText(p, 200)).filter(Boolean).slice(0, 6)
        : [];
      meta.highlights = Array.isArray(sum.highlights)
        ? sum.highlights
            .slice(0, 5)
            .map((h) => ({
              text: compactText(h?.text, 200),
              startMs: Number(h?.startMs) || 0,
              endMs: Number(h?.endMs) || 0,
            }))
            .filter((h) => h.text)
        : [];
    }
  }

  meta.status = 'ready';
  meta.stage = 'ready';
  meta.processedAt = Date.now();
  meta.error = null;

  return { meta, displayTranscript: enhance ? enhancedTranscript : originalTranscript };
}

/**
 * Full pipeline: raw STT → DeepSeek enhance → optional translation.
 * @param {{
 *   chatId: string;
 *   messageId: string;
 *   userId: string;
 *   clientTranscript?: string | null;
 *   enhance?: boolean;
 *   targetLang?: string | null;
 *   summarize?: boolean;
 *   io?: import('socket.io').Server | null;
 * }} opts
 */
async function processVoiceMessageTranscription(opts) {
  const { chatId, messageId, userId } = opts;
  if (!(await messageService.isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }

  const row = await one(
    `SELECT * FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL`,
    [messageId, chatId]
  );
  if (!row || !TRANSCRIBABLE_MESSAGE_TYPES.has(row.type)) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }

  const prefs = await getUserVoicePrefs(userId);
  const enhance = opts.enhance !== false && prefs.aiEnhanceEnabled;

  await updateMessageStage(chatId, messageId, {
    status: 'transcribing',
    stage: 'transcribing',
    error: null,
  });

  let meta;
  let display;
  try {
    const result = await runTranscriptionPipeline({
      clientTranscript: opts.clientTranscript,
      enhance,
      targetLang: opts.targetLang || prefs.preferredLang,
      summarize: opts.summarize,
      durationMs: Number(row.duration_ms || 0),
      showAiBadge: prefs.showAiBadge,
      fetchMedia: () => fetchMediaBase64ForMessageRow(row),
      onStage: (partial) => updateMessageStage(chatId, messageId, partial),
    });
    meta = result.meta;
    display = result.displayTranscript;
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'transcription_failed';
    await updateMessageStage(chatId, messageId, {
      status: 'failed',
      stage: 'failed',
      error: msg.slice(0, 200),
    });
    throw e;
  }

  await saveVoiceTranscriptMeta({ chatId, messageId, meta, displayTranscript: display });

  if (opts.io) {
    const ghostModerationService = require('./ghostModerationService');
    const mod = await ghostModerationService.tryModerateMessage({
      io: opts.io,
      chatId,
      messageId,
      senderUserId: String(row.sender_id || ''),
    });
    if (!mod) {
      await messageService.emitReceiveMessageToChatSockets(opts.io, chatId, messageId);
    }
  }

  return meta;
}

function scheduleVoiceTranscription(opts) {
  const key = `${opts.chatId}:${opts.messageId}`;
  if (inflightByMessage.has(key)) return inflightByMessage.get(key);

  const job = (async () => {
    try {
      await processVoiceMessageTranscription(opts);
    } catch (e) {
      console.warn('[voice-transcription]', opts.messageId, e instanceof Error ? e.message : e);
    } finally {
      inflightByMessage.delete(key);
    }
  })();

  inflightByMessage.set(key, job);
  return job;
}

async function enqueueAutoTranscriptionIfEnabled({ chatId, messageId, senderId, clientTranscript, io }) {
  const prefs = await getUserVoicePrefs(senderId);
  if (!prefs.autoTranscribeEnabled && !clientTranscript?.trim()) return;

  const meta = {
    status: 'queued',
    stage: 'queued',
    showAiBadge: prefs.showAiBadge,
    source: clientTranscript?.trim() ? 'device' : 'server',
  };
  await q(`UPDATE messages SET voice_transcript_meta = ? WHERE id = ? AND chat_id = ?`, [
    JSON.stringify(meta),
    messageId,
    chatId,
  ]);

  setImmediate(() => {
    scheduleVoiceTranscription({
      chatId,
      messageId,
      userId: senderId,
      clientTranscript: clientTranscript || null,
      enhance: prefs.aiEnhanceEnabled,
      io,
    });
  });
}

async function deleteVoiceTranscript({ chatId, messageId, userId }) {
  if (!(await messageService.isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(
    `UPDATE messages SET voice_transcript = NULL, voice_transcript_meta = NULL
     WHERE id = ? AND chat_id = ? AND type IN ('voice', 'video')`,
    [messageId, chatId]
  );
}

async function translateVoiceTranscript({ chatId, messageId, userId, targetLang }) {
  if (!(await messageService.isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const row = await one(`SELECT voice_transcript, voice_transcript_meta FROM messages WHERE id = ?`, [
    messageId,
  ]);
  const meta = parseVoiceTranscriptMeta(row?.voice_transcript_meta);
  const source =
    compactText(meta?.enhancedTranscript) ||
    compactText(meta?.originalTranscript) ||
    compactText(row?.voice_transcript);
  if (!source) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const { translatedText, detectedSourceLanguage } = await translateService.translateText({
    text: source,
    targetLang,
  });
  const next = {
    ...(meta || { status: 'ready', stage: 'ready' }),
    translations: {
      ...(meta?.translations || {}),
      [targetLang]: compactText(translatedText),
    },
    detectedLanguage: meta?.detectedLanguage || detectedSourceLanguage || null,
    status: 'ready',
    stage: 'ready',
    processedAt: Date.now(),
  };
  await q(`UPDATE messages SET voice_transcript_meta = ? WHERE id = ? AND chat_id = ?`, [
    JSON.stringify(next),
    messageId,
    chatId,
  ]);
  return next;
}

async function searchVoiceTranscriptsInChat({ chatId, userId, query, limit = 20 }) {
  if (!(await messageService.isMember(userId, chatId))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const qstr = compactText(query, 200).toLowerCase();
  if (!qstr) return [];

  const rows = await many(
    `SELECT id, voice_transcript, voice_transcript_meta, duration_ms, created_at
       FROM messages
      WHERE chat_id = ? AND type IN ('voice', 'video') AND deleted_at IS NULL
        AND (voice_transcript IS NOT NULL OR voice_transcript_meta IS NOT NULL)
      ORDER BY created_at DESC
      LIMIT 120`,
    [chatId]
  );

  /** @type {Array<{ messageId: string; score: number; snippet: string; sentAt: number }>} */
  const candidates = [];
  for (const r of rows) {
    const meta = parseVoiceTranscriptMeta(r.voice_transcript_meta);
    const hay = [
      r.voice_transcript,
      meta?.originalTranscript,
      meta?.enhancedTranscript,
      meta?.summary,
      ...(meta?.keyPoints || []),
      ...Object.values(meta?.translations || {}),
    ]
      .filter(Boolean)
      .join('\n')
      .toLowerCase();
    if (!hay.includes(qstr) && !qstr.split(/\s+/).some((w) => w.length > 2 && hay.includes(w))) continue;
    const snippet =
      compactText(meta?.enhancedTranscript || meta?.originalTranscript || r.voice_transcript, 160) ||
      r.type === 'video' ? 'Video message' : 'Voice message';
    candidates.push({
      messageId: r.id,
      score: hay.includes(qstr) ? 2 : 1,
      snippet,
      sentAt: Number(r.created_at) || 0,
    });
  }

  candidates.sort((a, b) => b.score - a.score || b.sentAt - a.sentAt);
  let results = candidates.slice(0, limit);

  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (key && results.length > 1 && qstr.length >= 4) {
    try {
      const model = ds.companionModel || 'deepseek-chat';
      const listing = results
        .map((r, i) => `${i + 1}. id=${r.messageId} text=${JSON.stringify(r.snippet)}`)
        .join('\n');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
      const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'Rank voice message snippets by semantic relevance to a search query. Return JSON: {"rankedIds":["messageId",...]} including only ids from the list.',
            },
            { role: 'user', content: `Query: ${qstr}\n\nSnippets:\n${listing}` },
          ],
        }),
      });
      clearTimeout(timer);
      const textBody = await res.text();
      const data = textBody.trim() ? JSON.parse(textBody) : {};
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content === 'string') {
        const parsed = JSON.parse(stripMarkdownFences(content));
        const ranked = Array.isArray(parsed.rankedIds) ? parsed.rankedIds : [];
        const byId = new Map(results.map((r) => [r.messageId, r]));
        const reordered = [];
        for (const id of ranked) {
          const hit = byId.get(String(id));
          if (hit) reordered.push(hit);
        }
        for (const r of results) {
          if (!reordered.includes(r)) reordered.push(r);
        }
        results = reordered.slice(0, limit);
      }
    } catch {
      /* keep keyword order */
    }
  }

  return results;
}

async function getVoiceTranscriptionPrefs(userId) {
  return getUserVoicePrefs(userId);
}

async function patchVoiceTranscriptionPrefs(userId, body) {
  const cur = await getUserVoicePrefs(userId);
  const autoTranscribeEnabled =
    body.autoTranscribeEnabled !== undefined
      ? Boolean(body.autoTranscribeEnabled)
      : cur.autoTranscribeEnabled;
  const aiEnhanceEnabled =
    body.aiEnhanceEnabled !== undefined ? Boolean(body.aiEnhanceEnabled) : cur.aiEnhanceEnabled;
  const showAiBadge =
    body.showAiBadge !== undefined ? Boolean(body.showAiBadge) : cur.showAiBadge;

  await q(
    `UPDATE users SET
       voice_auto_transcribe_enabled = ?,
       voice_ai_enhance_enabled = ?,
       voice_show_ai_badge = ?
     WHERE id = ?`,
    [autoTranscribeEnabled ? 1 : 0, aiEnhanceEnabled ? 1 : 0, showAiBadge ? 1 : 0, userId]
  );
  return {
    autoTranscribeEnabled,
    aiEnhanceEnabled,
    showAiBadge,
    preferredLang: cur.preferredLang,
  };
}

module.exports = {
  parseVoiceTranscriptMeta,
  displayTranscriptFromMeta,
  runTranscriptionPipeline,
  processVoiceMessageTranscription,
  scheduleVoiceTranscription,
  enqueueAutoTranscriptionIfEnabled,
  deleteVoiceTranscript,
  translateVoiceTranscript,
  searchVoiceTranscriptsInChat,
  getVoiceTranscriptionPrefs,
  patchVoiceTranscriptionPrefs,
  fetchMediaBase64ForClipRow,
  geminiRawTranscribe,
  MAX_SUMMARY_DURATION_MS,
  TRANSCRIBABLE_MESSAGE_TYPES,
};
