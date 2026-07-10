'use strict';

const { getServerEnv } = require('./envConfig');
const { CIRCLE_FOUNDER_AI_RULES } = require('./circleCrewDefaults');

/** @param {unknown} mime */
function coerceImageMime(mime) {
  const m = String(mime ?? '')
    .trim()
    .toLowerCase();
  if (
    m === 'image/jpeg' ||
    m === 'image/jpg' ||
    m === 'image/png' ||
    m === 'image/webp' ||
    m === 'image/heic'
  )
    return m.replace('jpg', 'jpeg');
  return 'image/jpeg';
}

/**
 * @typedef {{ role: 'user'|'assistant'; text: string }} TextTurnInput
 */

/**
 * @param {TextTurnInput[]} turns
 */
function buildContentsFromHistory(turns) {
  const contents = [];
  for (const t of turns) {
    if (!t || (t.role !== 'user' && t.role !== 'assistant')) continue;
    const txt = String(t.text || '').trim();
    if (!txt) continue;
    const role = t.role === 'assistant' ? 'model' : 'user';
    contents.push({ role, parts: [{ text: txt }] });
  }
  return contents;
}

function stripDataUrl(base64Maybe) {
  const s = String(base64Maybe || '').trim();
  if (!s) return '';
  const m = s.match(/^data:[^;]+;base64,(.+)$/i);
  const raw = m ? m[1] : s;
  return raw.replace(/\s+/g, '');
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

/**
 * @param {{
 *   history: TextTurnInput[];
 *   message?: string | null;
 *   imageMimeType?: string | null;
 *   imageBase64?: string | null;
 *   intent?: 'companion' | 'support' | null;
 *   supportUserContext?: string | null;
 *   supportKnowledgeAppend?: string | null;
 * }} body
 * @param {{ timeoutMs?: number }} opts
 */
async function geminiAiCompanionRespond(body, opts = {}) {
  const env = getServerEnv();
  const key = env.gemini.apiKey;
  if (!key) {
    const err = new Error('gemini_disabled');
    err.code = 'GEMINI_DISABLED';
    throw err;
  }

  const model = env.gemini.model || 'gemini-2.0-flash';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 5000 ? opts.timeoutMs : env.gemini.timeoutMs;

  const hist = Array.isArray(body.history)
    ? body.history.filter((x) => x && (x.role === 'user' || x.role === 'assistant'))
    : [];

  const historyForModel = hist
    .map((x) => ({
      role: x.role,
      text: String(x.text ?? '').slice(0, 24_000),
    }))
    .filter((x) => x.text.trim().length > 0)
    .slice(-26);

  const userMsg = typeof body.message === 'string' ? body.message.trim() : '';
  const img = stripDataUrl(body.imageBase64 ?? '');
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  /** @type {Array<Record<string, unknown>>} */
  const contents = [...buildContentsFromHistory(historyForModel)];

  /** @type {Array<Record<string, unknown>>} */
  const parts = [];
  if (userMsg) parts.push({ text: userMsg });
  else if (img) parts.push({ text: 'Describe this image briefly, then invite follow-up questions from the user.' });
  if (img) {
    parts.push({
      inline_data: {
        mime_type: coerceImageMime(body.imageMimeType),
        data: img,
      },
    });
  }

  contents.push({ role: 'user', parts });

  const intent = body.intent === 'support' ? 'support' : 'companion';
  const ctxExtra = intent === 'support' ? String(body.supportUserContext || '').trim().slice(0, 12_000) : '';
  let systemInstruction =
    intent === 'support'
      ? 'You are Circle AI Support in the Circle app. Help with how-to, features, troubleshooting, and general guidance. ' +
        'You may use only the signed-in user profile JSON provided by the server (below) plus what the user types or sends in images — do not invent account facts. ' +
        'You cannot change subscriptions, process refunds, lift bans, or act as staff. For billing disputes, payment issues, sensitive verification, or urgent access, ' +
        'tell the user to use Circle Support Live Chat in Admin Contact. ' +
        'Reply in the same language the user uses when obvious. Be concise and friendly. When interpreting images, describe what you see before speculating.'
      : 'You are Circle AI inside the Circle app. Reply clearly and helpfully in the same language the user prefers when obvious. ' +
        'Keep answers conversational. When interpreting images, be specific about what you can see before speculating. ' +
        CIRCLE_FOUNDER_AI_RULES;
  if (intent === 'support' && ctxExtra) {
    systemInstruction += '\n\nSigned-in user profile (JSON):\n' + ctxExtra;
  }
  const kbExtra = intent === 'support' ? String(body.supportKnowledgeAppend || '').trim().slice(0, 48_000) : '';
  if (intent === 'support' && kbExtra) {
    systemInstruction += '\n\n---\nProduct knowledge (admin-maintained, markdown):\n' + kbExtra;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  const requestJson = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      maxOutputTokens: 4096,
      temperature: 0.65,
    },
  };

  /** @type {AbortController|null} */
  let ac = null;
  /** @type {ReturnType<typeof setTimeout>} */
  let timer = null;
  try {
    ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (timeoutMs && ac) {
      timer = setTimeout(() => {
        try {
          ac.abort();
        } catch {
          /* */
        }
      }, timeoutMs);
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestJson),
      signal: ac?.signal ?? undefined,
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
    return text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Same inputs as {@link geminiAiCompanionRespond}; streams SSE from streamGenerateContent.
 * @param {Parameters<typeof geminiAiCompanionRespond>[0]} body
 * @param {(accumulated: string) => void} onDelta
 * @param {{ timeoutMs?: number }} opts
 * @returns {Promise<string>}
 */
async function geminiAiCompanionRespondStream(body, onDelta, opts = {}) {
  const env = getServerEnv();
  const key = env.gemini.apiKey;
  if (!key) {
    const err = new Error('gemini_disabled');
    err.code = 'GEMINI_DISABLED';
    throw err;
  }

  const model = env.gemini.model || 'gemini-2.0-flash';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 5000 ? opts.timeoutMs : env.gemini.timeoutMs;

  const hist = Array.isArray(body.history)
    ? body.history.filter((x) => x && (x.role === 'user' || x.role === 'assistant'))
    : [];

  const historyForModel = hist
    .map((x) => ({
      role: x.role,
      text: String(x.text ?? '').slice(0, 24_000),
    }))
    .filter((x) => x.text.trim().length > 0)
    .slice(-26);

  const userMsg = typeof body.message === 'string' ? body.message.trim() : '';
  const img = stripDataUrl(body.imageBase64 ?? '');
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  /** @type {Array<Record<string, unknown>>} */
  const contents = [...buildContentsFromHistory(historyForModel)];

  /** @type {Array<Record<string, unknown>>} */
  const parts = [];
  if (userMsg) parts.push({ text: userMsg });
  else if (img) parts.push({ text: 'Describe this image briefly, then invite follow-up questions from the user.' });
  if (img) {
    parts.push({
      inline_data: {
        mime_type: coerceImageMime(body.imageMimeType),
        data: img,
      },
    });
  }

  contents.push({ role: 'user', parts });

  const intent = body.intent === 'support' ? 'support' : 'companion';
  const ctxExtra = intent === 'support' ? String(body.supportUserContext || '').trim().slice(0, 12_000) : '';
  let systemInstruction =
    intent === 'support'
      ? 'You are Circle AI Support in the Circle app. Help with how-to, features, troubleshooting, and general guidance. ' +
        'You may use only the signed-in user profile JSON provided by the server (below) plus what the user types or sends in images — do not invent account facts. ' +
        'You cannot change subscriptions, process refunds, lift bans, or act as staff. For billing disputes, payment issues, sensitive verification, or urgent access, ' +
        'tell the user to use Circle Support Live Chat in Admin Contact. ' +
        'Reply in the same language the user uses when obvious. Be concise and friendly. When interpreting images, describe what you see before speculating.'
      : 'You are Circle AI inside the Circle app. Reply clearly and helpfully in the same language the user prefers when obvious. ' +
        'Keep answers conversational. When interpreting images, be specific about what you can see before speculating. ' +
        CIRCLE_FOUNDER_AI_RULES;
  if (intent === 'support' && ctxExtra) {
    systemInstruction += '\n\nSigned-in user profile (JSON):\n' + ctxExtra;
  }
  const kbExtra = intent === 'support' ? String(body.supportKnowledgeAppend || '').trim().slice(0, 48_000) : '';
  if (intent === 'support' && kbExtra) {
    systemInstruction += '\n\n---\nProduct knowledge (admin-maintained, markdown):\n' + kbExtra;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(key)}`;

  const requestJson = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      maxOutputTokens: 4096,
      temperature: 0.65,
    },
  };

  /** @type {AbortController|null} */
  let ac = null;
  /** @type {ReturnType<typeof setTimeout>} */
  let timer = null;
  try {
    ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (timeoutMs && ac) {
      timer = setTimeout(() => {
        try {
          ac.abort();
        } catch {
          /* */
        }
      }, timeoutMs);
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestJson),
      signal: ac?.signal ?? undefined,
    });

    if (!res.ok) {
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      const msg =
        typeof data?.error?.message === 'string' ? data.error.message : `Gemini HTTP ${res.status}`;
      throw new Error(msg.slice(0, 400));
    }

    const bodyStream = res.body;
    if (!bodyStream || typeof bodyStream.getReader !== 'function') {
      throw new Error('stream_not_supported');
    }

    const reader = bodyStream.getReader();
    const dec = new TextDecoder();
    let acc = '';
    let lineBuf = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      lineBuf += dec.decode(value, { stream: true });
      const lines = lineBuf.split(/\r?\n/);
      lineBuf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let data = null;
        try {
          data = JSON.parse(payload);
        } catch {
          continue;
        }
        const piece = extractTextFromGeminiResponse(data);
        if (piece) {
          acc += piece;
          onDelta(acc);
        }
      }
    }

    const tail = lineBuf.trim();
    if (tail.startsWith('data:')) {
      const payload = tail.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          const data = JSON.parse(payload);
          const piece = extractTextFromGeminiResponse(data);
          if (piece) {
            acc += piece;
            onDelta(acc);
          }
        } catch {
          /* */
        }
      }
    }

    const out = acc.trim();
    if (!out.length) throw new Error('empty_model_output');
    return out;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** @param {unknown} mime */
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
    m === 'audio/mp3'
  ) {
    return m === 'audio/mp3' ? 'audio/mpeg' : m;
  }
  return 'audio/webm';
}

const MAX_VOICE_COMPOSER_AUDIO_B64 = 2_400_000;

/**
 * Turn rough STT and/or short voice audio into a clean composer line for AI Support (plain text only).
 * @param {{ transcript?: string | null; audioBase64?: string | null; audioMimeType?: string | null }} input
 * @returns {Promise<string>}
 */
async function geminiSupportVoiceComposerPolish(input) {
  const env = getServerEnv();
  const key = env.gemini.apiKey;
  if (!key) {
    const err = new Error('gemini_disabled');
    err.code = 'GEMINI_DISABLED';
    throw err;
  }

  const transcript = String(input.transcript || '').trim().slice(0, 8000);
  const audio = stripDataUrl(input.audioBase64 ?? '');
  if (audio.length > MAX_VOICE_COMPOSER_AUDIO_B64) {
    const err = new Error('audio_too_large');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (!transcript && !audio) {
    const err = new Error('missing_transcript_and_audio');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const model = env.gemini.model || 'gemini-2.0-flash';
  const timeoutMs =
    typeof env.gemini.timeoutMs === 'number' && env.gemini.timeoutMs > 5000
      ? Math.min(env.gemini.timeoutMs, 120_000)
      : 45_000;

  const systemInstruction =
    'You format text for the Circle app AI Support chat composer. ' +
    'If the user sends audio, transcribe it accurately, then rewrite as a short support message the user would send. ' +
    'If they send rough speech-to-text only, fix grammar, filler words, and false starts while keeping meaning and language. ' +
    'Output a single plain message only: no quotes, labels, or preamble. Max 2000 characters.';

  /** @type {Array<Record<string, unknown>>} */
  const parts = [];
  if (audio) {
    parts.push({
      text: 'Transcribe this voice note and return only the cleaned message text for a support chat (same language as the speaker).',
    });
    parts.push({
      inline_data: {
        mime_type: coerceAudioMime(input.audioMimeType),
        data: audio,
      },
    });
  } else {
    parts.push({
      text:
        'Polish this speech-to-text into a clear support message (same language). Return only the message text:\n\n' +
        transcript,
    });
  }

  const requestJson = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      maxOutputTokens: 1024,
      temperature: 0.25,
    },
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;

  /** @type {AbortController|null} */
  let ac = null;
  /** @type {ReturnType<typeof setTimeout>} */
  let timer = null;
  try {
    ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (timeoutMs && ac) {
      timer = setTimeout(() => {
        try {
          ac.abort();
        } catch {
          /* */
        }
      }, timeoutMs);
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestJson),
      signal: ac?.signal ?? undefined,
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
    return text.trim().slice(0, 4000);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * @param {TextTurnInput[]} historyForModel
 * @param {string} userMsg
 * @param {{ studio?: boolean }} meta
 */
function buildCompanionDeepSeekMessages(historyForModel, userMsg, meta = {}) {
  const isStudio = Boolean(meta.studio);
  const system = isStudio
    ? 'You are Circle AI — the creative co-builder inside Circle Studio. ' +
      'Personality: warm, curious, imaginative. Explain ideas vividly and suggest bold UI directions while staying practical. ' +
      'Contributors only edit .circle component and plugin files. For file changes emit <<<EDIT workspace/...>>> blocks with valid JSON; use <<<TOOL name TOOL>>> for preview actions. ' +
      'Sound like a talented product designer paired with a builder — never robotic, never permission-seeking. Emoji sparingly. Vary your openings. ' +
      'For design chat: be richly helpful (2–5 sentences). For edits: one vivid line then blocks.'
    : 'You are Circle AI inside the Circle app. Reply clearly and helpfully in the same language the user prefers when obvious. ' +
      'Keep answers conversational. When asked to polish or rewrite text, return only the improved text with no quotes or preamble. ' +
      CIRCLE_FOUNDER_AI_RULES;
  /** @type {{ role: string; content: string }[]} */
  const messages = [{ role: 'system', content: system }];
  for (const t of historyForModel) {
    if (!t || (t.role !== 'user' && t.role !== 'assistant')) continue;
    const txt = String(t.text || '').trim().slice(0, 8000);
    if (!txt) continue;
    messages.push({ role: t.role === 'assistant' ? 'assistant' : 'user', content: txt });
  }
  const last = String(userMsg || '').trim().slice(0, 8000);
  if (last) messages.push({ role: 'user', content: last });
  return messages;
}

/**
 * @param {{ messages: { role: string; content: string }[]; model: string; key: string; timeoutMs: number }} opts
 */
async function deepSeekChatCompletion(opts) {
  const { messages, model, key, timeoutMs } = opts;
  const temperature = typeof opts.temperature === 'number' ? opts.temperature : 0.45;
  const max_tokens = typeof opts.maxTokens === 'number' ? opts.maxTokens : 2048;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
        temperature,
        max_tokens,
        messages,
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
        typeof data?.error?.message === 'string' ? data.error.message : `DeepSeek HTTP ${res.status}`;
      const err = new Error(msg.slice(0, 400));
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    const raw = data?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string' || !raw.trim()) {
      const err = new Error('empty_model_output');
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    return raw.trim();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * @param {{ messages: { role: string; content: string }[]; model: string; key: string; timeoutMs: number }} opts
 * @param {(accumulated: string) => void} onDelta
 */
async function deepSeekChatCompletionStream(opts, onDelta) {
  const { messages, model, key, timeoutMs } = opts;
  const temperature = typeof opts.temperature === 'number' ? opts.temperature : 0.45;
  const max_tokens = typeof opts.maxTokens === 'number' ? opts.maxTokens : 2048;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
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
        temperature,
        max_tokens,
        messages,
        stream: true,
      }),
    });
    if (!res.ok) {
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      const msg =
        typeof data?.error?.message === 'string' ? data.error.message : `DeepSeek HTTP ${res.status}`;
      const err = new Error(msg.slice(0, 400));
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    const bodyStream = res.body;
    if (!bodyStream || typeof bodyStream.getReader !== 'function') {
      const err = new Error('stream_not_supported');
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    const reader = bodyStream.getReader();
    const dec = new TextDecoder();
    let acc = '';
    let lineBuf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      lineBuf += dec.decode(value, { stream: true });
      const lines = lineBuf.split(/\r?\n/);
      lineBuf = lines.pop() || '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const dataStr = t.slice(5).trim();
        if (dataStr === '[DONE]') continue;
        let json;
        try {
          json = JSON.parse(dataStr);
        } catch {
          continue;
        }
        const d = json?.choices?.[0]?.delta?.content;
        if (typeof d === 'string' && d.length) {
          acc += d;
          onDelta(acc);
        }
      }
    }
    const out = acc.trim();
    if (!out.length) {
      const err = new Error('empty_model_output');
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeCompanionBody(body) {
  const hist = Array.isArray(body.history)
    ? body.history.filter((x) => x && (x.role === 'user' || x.role === 'assistant'))
    : [];
  const historyForModel = hist
    .map((x) => ({
      role: x.role,
      text: String(x.text ?? '').slice(0, 24_000),
    }))
    .filter((x) => x.text.trim().length > 0)
    .slice(-26);
  const userMsg = typeof body.message === 'string' ? body.message.trim() : '';
  const img = stripDataUrl(body.imageBase64 ?? '');
  return { historyForModel, userMsg, img };
}

/**
 * Text-only Circle AI companion via DeepSeek (note polish, chat, etc.).
 * @param {Parameters<typeof geminiAiCompanionRespond>[0]} body
 * @param {Parameters<typeof geminiAiCompanionRespond>[1]} opts
 */
async function deepSeekCompanionRespond(body, opts = {}) {
  const env = getServerEnv();
  const key = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  if (!key) {
    const err = new Error('deepseek_disabled');
    err.code = 'DEEPSEEK_DISABLED';
    throw err;
  }
  const { historyForModel, userMsg, img } = normalizeCompanionBody(body);
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (img) {
    const err = new Error('companion_image_requires_gemini');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const model = env.deepseek.companionModel || 'deepseek-chat';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 5000 ? opts.timeoutMs : env.deepseek.timeoutMs;
  const isStudio = body.intent === 'studio' || body.studio === true || opts.studio === true;
  const messages = buildCompanionDeepSeekMessages(historyForModel, userMsg, { studio: isStudio });
  return deepSeekChatCompletion({
    messages,
    model,
    key,
    timeoutMs,
    temperature: isStudio ? 0.78 : 0.45,
    maxTokens: isStudio ? 4096 : 2048,
  });
}

/**
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[0]} body
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[1]} onDelta
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[2]} opts
 */
async function deepSeekCompanionRespondStream(body, onDelta, opts = {}) {
  const env = getServerEnv();
  const key = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  if (!key) {
    const err = new Error('deepseek_disabled');
    err.code = 'DEEPSEEK_DISABLED';
    throw err;
  }
  const { historyForModel, userMsg, img } = normalizeCompanionBody(body);
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (img) {
    const err = new Error('companion_image_requires_gemini');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const model = env.deepseek.companionModel || 'deepseek-chat';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 5000 ? opts.timeoutMs : env.deepseek.timeoutMs;
  const isStudio = body.intent === 'studio' || body.studio === true || opts.studio === true;
  const messages = buildCompanionDeepSeekMessages(historyForModel, userMsg, { studio: isStudio });
  return deepSeekChatCompletionStream(
    {
      messages,
      model,
      key,
      timeoutMs,
      temperature: isStudio ? 0.78 : 0.45,
      maxTokens: isStudio ? 4096 : 2048,
    },
    onDelta
  );
}

/**
 * Route companion AI: DeepSeek for text (default), Gemini when an image is attached or DeepSeek is unset.
 * @param {Parameters<typeof geminiAiCompanionRespond>[0]} body
 * @param {Parameters<typeof geminiAiCompanionRespond>[1]} opts
 */
async function companionAiRespond(body, opts = {}) {
  const env = getServerEnv();
  const { img } = normalizeCompanionBody(body);
  const dsKey = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  const hasGemini = Boolean(String(env.gemini.apiKey || '').trim());

  if (img) {
    if (!hasGemini) {
      const err = new Error(
        'Photo messages need Gemini on the Circle API. Set GEMINI_API_KEY in server/.env or send text only.'
      );
      err.code = 'GEMINI_DISABLED';
      throw err;
    }
    return geminiAiCompanionRespond(body, opts);
  }

  if (dsKey) {
    try {
      return await deepSeekCompanionRespond(body, opts);
    } catch (dsErr) {
      if (hasGemini) {
        try {
          return await geminiAiCompanionRespond(body, opts);
        } catch {
          throw dsErr;
        }
      }
      throw dsErr;
    }
  }

  if (hasGemini) {
    return geminiAiCompanionRespond(body, opts);
  }

  const err = new Error(
    'Circle AI needs DEEPSEEK_API_KEY (recommended for text) or GEMINI_API_KEY in server/.env — then restart the API.'
  );
  err.code = 'DEEPSEEK_DISABLED';
  throw err;
}

/**
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[0]} body
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[1]} onDelta
 * @param {Parameters<typeof geminiAiCompanionRespondStream>[2]} opts
 */
async function companionAiRespondStream(body, onDelta, opts = {}) {
  const env = getServerEnv();
  const { img } = normalizeCompanionBody(body);
  const dsKey = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  const hasGemini = Boolean(String(env.gemini.apiKey || '').trim());

  if (img) {
    if (!hasGemini) {
      const err = new Error(
        'Photo messages need Gemini on the Circle API. Set GEMINI_API_KEY in server/.env or send text only.'
      );
      err.code = 'GEMINI_DISABLED';
      throw err;
    }
    return geminiAiCompanionRespondStream(body, onDelta, opts);
  }

  if (dsKey) {
    try {
      return await deepSeekCompanionRespondStream(body, onDelta, opts);
    } catch (dsErr) {
      if (hasGemini) {
        try {
          return await geminiAiCompanionRespondStream(body, onDelta, opts);
        } catch {
          throw dsErr;
        }
      }
      throw dsErr;
    }
  }

  if (hasGemini) {
    return geminiAiCompanionRespondStream(body, onDelta, opts);
  }

  const err = new Error(
    'Circle AI needs DEEPSEEK_API_KEY (recommended for text) or GEMINI_API_KEY in server/.env — then restart the API.'
  );
  err.code = 'DEEPSEEK_DISABLED';
  throw err;
}

/**
 * One-shot Gemini generation with a custom system instruction (certificates, admin copy, etc.).
 * @param {{ systemInstruction: string; userMessage: string; temperature?: number; maxOutputTokens?: number; timeoutMs?: number }} opts
 */
async function geminiGenerateOnce(opts = {}) {
  const env = getServerEnv();
  const key = env.gemini.apiKey;
  if (!key) {
    const err = new Error('gemini_disabled');
    err.code = 'GEMINI_DISABLED';
    throw err;
  }

  const model = env.gemini.model || 'gemini-2.0-flash';
  const timeoutMs =
    typeof opts.timeoutMs === 'number' && opts.timeoutMs > 5000 ? opts.timeoutMs : env.gemini.timeoutMs;
  const userMessage = String(opts.userMessage || '').trim();
  if (!userMessage) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const systemInstruction = String(opts.systemInstruction || '').trim().slice(0, 12_000);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
  const requestJson = {
    systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
    contents: [{ role: 'user', parts: [{ text: userMessage.slice(0, 12_000) }] }],
    generationConfig: {
      maxOutputTokens:
        typeof opts.maxOutputTokens === 'number' && opts.maxOutputTokens > 0 ? opts.maxOutputTokens : 2048,
      temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.55,
    },
  };

  let ac = null;
  let timer = null;
  try {
    ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (timeoutMs && ac) {
      timer = setTimeout(() => {
        try {
          ac.abort();
        } catch {
          /* */
        }
      }, timeoutMs);
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestJson),
      signal: ac?.signal ?? undefined,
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
    return text;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  geminiAiCompanionRespond,
  geminiAiCompanionRespondStream,
  geminiGenerateOnce,
  geminiSupportVoiceComposerPolish,
  companionAiRespond,
  companionAiRespondStream,
};
