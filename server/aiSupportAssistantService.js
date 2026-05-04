'use strict';

const { one } = require('./db');
const { getServerEnv } = require('./envConfig');
const { geminiAiCompanionRespond, geminiAiCompanionRespondStream } = require('./aiCompanionGeminiService');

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
  const m = s.match(/^data:[^;]+;base64,(.+)$/i);
  const raw = m ? m[1] : s;
  return raw.replace(/\s+/g, '');
}

/** Admin-editable product knowledge (stored in app_config as JSON string or { markdown }). */
async function loadSupportKnowledgeMarkdown() {
  try {
    const row = await one('SELECT value_json FROM app_config WHERE key = ? LIMIT 1', ['ai.supportKnowledgeMd']);
    const raw = row && typeof row.value_json === 'string' ? row.value_json.trim() : '';
    if (!raw) return '';
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string') return parsed.slice(0, 64_000);
      if (parsed && typeof parsed.markdown === 'string') return String(parsed.markdown).slice(0, 64_000);
    } catch {
      return raw.slice(0, 64_000);
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * @param {string} userId
 * @returns {Promise<string>}
 */
async function loadSupportUserContextJson(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return '{}';
  try {
    const row = await one(
      `SELECT
        display_name,
        circle_id,
        email,
        is_verified,
        account_status,
        profile_completed,
        onboarding_completed,
        translation_lang,
        auto_translate_enabled,
        gender,
        country,
        bio,
        who_can_message,
        who_can_invite,
        profile_visibility,
        notify_messages,
        notify_circle_activity,
        notify_mentions,
        notify_email
       FROM users WHERE id = ? LIMIT 1`,
      [uid]
    );
    if (!row) return '{}';
    const bio = typeof row.bio === 'string' ? row.bio.trim().slice(0, 1200) : '';
    const pack = {
      displayName: typeof row.display_name === 'string' ? row.display_name.trim() : '',
      circleId: typeof row.circle_id === 'string' ? row.circle_id.trim() : '',
      email: typeof row.email === 'string' ? row.email.trim() : '',
      emailVerified: Boolean(Number(row.is_verified)),
      accountStatus: typeof row.account_status === 'string' ? row.account_status.trim() : '',
      profileCompleted: Boolean(Number(row.profile_completed)),
      onboardingCompleted: Boolean(Number(row.onboarding_completed)),
      translationLang: typeof row.translation_lang === 'string' ? row.translation_lang.trim() : '',
      autoTranslateEnabled: Boolean(Number(row.auto_translate_enabled)),
      gender: typeof row.gender === 'string' ? row.gender.trim() : '',
      country: typeof row.country === 'string' ? row.country.trim() : '',
      bio: bio || undefined,
      whoCanMessage: typeof row.who_can_message === 'string' ? row.who_can_message.trim() : '',
      whoCanInvite: typeof row.who_can_invite === 'string' ? row.who_can_invite.trim() : '',
      profileVisibility: typeof row.profile_visibility === 'string' ? row.profile_visibility.trim() : '',
      notifyMessages: Boolean(Number(row.notify_messages)),
      notifyCircleActivity: Boolean(Number(row.notify_circle_activity)),
      notifyMentions: Boolean(Number(row.notify_mentions)),
      notifyEmail: Boolean(Number(row.notify_email)),
    };
    return JSON.stringify(pack);
  } catch {
    return '{}';
  }
}

/**
 * @param {{ role: 'user'|'assistant'; text: string }[]} historyForModel
 * @param {string} userMsg
 * @param {string} userContextJson
 * @param {string} knowledgeMd
 */
function buildDeepSeekMessages(historyForModel, userMsg, userContextJson, knowledgeMd) {
  const kb = String(knowledgeMd || '').trim().slice(0, 48_000);
  const system =
    'You are Circle AI Support. You help the signed-in user with Circle app features, account settings they can change themselves, troubleshooting, and how-to. ' +
    'Use the JSON user profile only to personalize answers; never claim you performed server-side actions (refunds, bans, manual verifications). ' +
    'For billing disputes, payment issues, bans, or anything requiring staff, direct them to Circle Support live chat (Admin Contact). ' +
    'Treat the product knowledge section as authoritative for how the app works; if it conflicts with a guess, follow the knowledge section. ' +
    'Reply in the same language the user writes in when obvious. Be concise and friendly.\n\n' +
    'User profile (JSON):\n' +
    String(userContextJson || '{}').slice(0, 12_000) +
    (kb ? `\n\n---\nProduct knowledge (admin markdown, ai.md):\n${kb}` : '');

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
        temperature: 0.45,
        max_tokens: 2048,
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
    if (typeof raw !== 'string') {
      const err = new Error('empty_model_output');
      err.code = 'DEEPSEEK_UPSTREAM';
      throw err;
    }
    const out = raw.trim();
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

/**
 * @param {{ messages: { role: string; content: string }[]; model: string; key: string; timeoutMs: number }} opts
 * @param {(accumulated: string) => void} onDelta
 */
async function deepSeekChatCompletionStream(opts, onDelta) {
  const { messages, model, key, timeoutMs } = opts;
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
        temperature: 0.45,
        max_tokens: 2048,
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
    const tail = lineBuf.trim();
    if (tail.startsWith('data:')) {
      const dataStr = tail.slice(5).trim();
      if (dataStr && dataStr !== '[DONE]') {
        try {
          const json = JSON.parse(dataStr);
          const d = json?.choices?.[0]?.delta?.content;
          if (typeof d === 'string' && d.length) {
            acc += d;
            onDelta(acc);
          }
        } catch {
          /* */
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

/**
 * @param {string} circleUserId
 * @param {{
 *   history: unknown;
 *   message?: string | null;
 *   imageMimeType?: string | null;
 *   imageBase64?: string | null;
 * }} body
 */
async function supportAssistantRespond(circleUserId, body) {
  const [userContextJson, knowledgeMd] = await Promise.all([
    loadSupportUserContextJson(circleUserId),
    loadSupportKnowledgeMarkdown(),
  ]);
  const hist = Array.isArray(body.history)
    ? body.history.filter((x) => x && (x.role === 'user' || x.role === 'assistant'))
    : [];
  const historyForModel = hist
    .map((x) => ({
      role: x.role,
      text: String(x.text ?? '').slice(0, 24_000),
    }))
    .filter((x) => x.text.trim().length > 0)
    .slice(-24);

  const userMsg = typeof body.message === 'string' ? body.message.trim() : '';
  const img = stripDataUrl(body.imageBase64 ?? '');
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const geminiPayload = {
    history: historyForModel,
    message: userMsg,
    imageMimeType: body.imageMimeType,
    imageBase64: body.imageBase64,
    intent: 'support',
    supportUserContext: userContextJson,
    supportKnowledgeAppend: knowledgeMd,
  };

  const env = getServerEnv();
  const dsKey = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  const hasGemini = Boolean(String(env.gemini.apiKey || '').trim());

  if (img) {
    if (!hasGemini) {
      const err = new Error(
        'Photo messages need Gemini on the Circle API. Set GEMINI_API_KEY or GOOGLE_API_KEY in server/.env and restart.'
      );
      err.code = 'AI_SUPPORT_PHOTO_DISABLED';
      throw err;
    }
    return geminiAiCompanionRespond(geminiPayload);
  }

  if (!dsKey && !hasGemini) {
    const err = new Error(
      'AI Support needs DEEPSEEK_API_KEY (text, recommended) and/or GEMINI_API_KEY in server/.env — then restart the API.'
    );
    err.code = 'AI_SUPPORT_NOT_CONFIGURED';
    throw err;
  }

  if (dsKey) {
    try {
      const model = env.deepseek.companionModel || 'deepseek-chat';
      const messages = buildDeepSeekMessages(historyForModel, userMsg, userContextJson, knowledgeMd);
      return await deepSeekChatCompletion({
        messages,
        model,
        key: dsKey,
        timeoutMs: env.deepseek.timeoutMs,
      });
    } catch (e) {
      if (!hasGemini) throw e;
      try {
        return await geminiAiCompanionRespond(geminiPayload);
      } catch {
        throw e;
      }
    }
  }

  return geminiAiCompanionRespond(geminiPayload);
}

/**
 * @param {string} circleUserId
 * @param {{
 *   history: unknown;
 *   message?: string | null;
 *   imageMimeType?: string | null;
 *   imageBase64?: string | null;
 * }} body
 * @param {(accumulated: string) => void} onDelta
 */
async function supportAssistantRespondStream(circleUserId, body, onDelta) {
  const [userContextJson, knowledgeMd] = await Promise.all([
    loadSupportUserContextJson(circleUserId),
    loadSupportKnowledgeMarkdown(),
  ]);
  const hist = Array.isArray(body.history)
    ? body.history.filter((x) => x && (x.role === 'user' || x.role === 'assistant'))
    : [];
  const historyForModel = hist
    .map((x) => ({
      role: x.role,
      text: String(x.text ?? '').slice(0, 24_000),
    }))
    .filter((x) => x.text.trim().length > 0)
    .slice(-24);

  const userMsg = typeof body.message === 'string' ? body.message.trim() : '';
  const img = stripDataUrl(body.imageBase64 ?? '');
  if (!userMsg && !img) {
    const err = new Error('missing_message');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const geminiPayload = {
    history: historyForModel,
    message: userMsg,
    imageMimeType: body.imageMimeType,
    imageBase64: body.imageBase64,
    intent: 'support',
    supportUserContext: userContextJson,
    supportKnowledgeAppend: knowledgeMd,
  };

  const env = getServerEnv();
  const dsKey = sanitizeDeepSeekApiKey(env.deepseek.apiKey);
  const hasGemini = Boolean(String(env.gemini.apiKey || '').trim());

  if (img) {
    if (!hasGemini) {
      const err = new Error(
        'Photo messages need Gemini on the Circle API. Set GEMINI_API_KEY or GOOGLE_API_KEY in server/.env and restart.'
      );
      err.code = 'AI_SUPPORT_PHOTO_DISABLED';
      throw err;
    }
    return geminiAiCompanionRespondStream(geminiPayload, onDelta, {});
  }

  if (!dsKey && !hasGemini) {
    const err = new Error(
      'AI Support needs DEEPSEEK_API_KEY (text, recommended) and/or GEMINI_API_KEY in server/.env — then restart the API.'
    );
    err.code = 'AI_SUPPORT_NOT_CONFIGURED';
    throw err;
  }

  if (dsKey) {
    try {
      const model = env.deepseek.companionModel || 'deepseek-chat';
      const messages = buildDeepSeekMessages(historyForModel, userMsg, userContextJson, knowledgeMd);
      return await deepSeekChatCompletionStream(
        {
          messages,
          model,
          key: dsKey,
          timeoutMs: env.deepseek.timeoutMs,
        },
        onDelta
      );
    } catch (e) {
      if (!hasGemini) throw e;
      try {
        return await geminiAiCompanionRespondStream(geminiPayload, onDelta, {});
      } catch {
        throw e;
      }
    }
  }

  return geminiAiCompanionRespondStream(geminiPayload, onDelta, {});
}

module.exports = {
  supportAssistantRespond,
  supportAssistantRespondStream,
  loadSupportUserContextJson,
  loadSupportKnowledgeMarkdown,
};
