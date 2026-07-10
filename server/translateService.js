/**
 * Server-side translation proxy (keeps API keys off the client).
 * Uses DeepSeek chat completion API when DEEPSEEK_API_KEY is set.
 */

const { getServerEnv } = require('./envConfig');

const MAX_CHARS = 5000;

/** Trim and strip accidental wrapping quotes from .env / Fly secrets. */
function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Normalize client / DB language tags (e.g. zh_CN, en_US) for prompts and sanitization.
 */
function normalizeTargetLangCode(targetLang) {
  const raw = String(targetLang ?? 'en')
    .trim()
    .replace(/_/g, '-');
  const sanitized = raw.replace(/[^a-zA-Z-]/g, '').slice(0, 16);
  return sanitized || 'en';
}

function stripMarkdownFences(s) {
  let t = String(s).replace(/^\uFEFF/, '').trim();
  const fence = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) return fence[1].trim();
  return t;
}

function parseAssistantPayload(content) {
  if (content && typeof content === 'object') return content;
  if (typeof content !== 'string') return {};

  const stripped = stripMarkdownFences(content.trim());
  try {
    return JSON.parse(stripped);
  } catch {}

  const jsonObjectMatch = stripped.match(/\{[\s\S]*\}/);
  if (jsonObjectMatch?.[0]) {
    try {
      return JSON.parse(jsonObjectMatch[0]);
    } catch {}
  }
  return {};
}

function pickTranslationFields(obj) {
  if (!obj || typeof obj !== 'object') {
    return { translatedText: '', detectedSourceLanguage: null };
  }
  const t =
    obj.translatedText ??
    obj.translated_text ??
    obj.translation ??
    obj.output ??
    obj.result;
  const d =
    obj.detectedSourceLanguage ??
    obj.detected_source_language ??
    obj.sourceLanguage ??
    obj.source_lang ??
    obj.source;
  return {
    translatedText: t != null ? String(t).trim() : '',
    detectedSourceLanguage: d != null && String(d).trim() ? String(d).trim() : null,
  };
}

/** When the model ignores JSON mode and returns only the translation string. */
function plainTextTranslationFallback(raw) {
  if (typeof raw !== 'string') return '';
  const s = stripMarkdownFences(raw);
  if (!s) return '';
  if (s.startsWith('{')) return '';
  return s.trim();
}

/** DeepSeek-only path (fallback / force quality). */
async function translateTextDeepSeekOnly({ text, targetLang }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  const model = ds.translateModel;
  if (!key) {
    const err = new Error('TRANSLATE_DISABLED');
    err.code = 'TRANSLATE_DISABLED';
    throw err;
  }
  const q = String(text ?? '').trim().slice(0, MAX_CHARS);
  if (!q) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const target = normalizeTargetLangCode(targetLang);
  if (!target) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const systemPrompt =
    'You are a translation engine. Return only a JSON object with keys "translatedText" (string) and "detectedSourceLanguage" (string or null). No markdown fences, no commentary.';
  const userPrompt = [
    `Translate the input text into target language code: ${target}.`,
    'Preserve tone and meaning.',
    'If text is already in target language, return it unchanged in translatedText.',
    'For detectedSourceLanguage, return BCP-47 short code when possible (examples: en, hi, zh-CN).',
    `Input text:\n${q}`,
  ].join('\n');

  const data = await requestDeepSeek({
    key,
    model,
    systemPrompt,
    userPrompt,
  });

  const content = data?.choices?.[0]?.message?.content;
  if (content == null || (typeof content === 'string' && !content.trim())) {
    const err = new Error('deepseek_empty_content');
    err.code = 'UPSTREAM';
    throw err;
  }

  let { translatedText: translated, detectedSourceLanguage } = pickTranslationFields(
    parseAssistantPayload(content)
  );

  if (!translated) {
    translated = plainTextTranslationFallback(typeof content === 'string' ? content : '');
  }

  if (!translated) {
    translated = await translatePlainFallback({ key, model, target, q });
    detectedSourceLanguage = detectedSourceLanguage ?? null;
  }

  if (!translated) {
    const err = new Error('EMPTY_TRANSLATION');
    err.code = 'UPSTREAM';
    throw err;
  }
  return { translatedText: translated, detectedSourceLanguage };
}

/** Local NLLB first (via aiRouter), then DeepSeek fallback. */
async function translateText({ text, targetLang, forceDeepSeek = false, autoBulk = false }) {
  const aiRouter = require('./aiRouter');
  const out = await aiRouter.translate({ text, targetLang, forceDeepSeek, autoBulk });
  return {
    translatedText: out.translatedText,
    detectedSourceLanguage: out.detectedSourceLanguage ?? null,
    provider: out.provider,
  };
}

/** Last resort: ask for raw translation only (no JSON). */
async function translatePlainFallback({ key, model, target, q }) {
  const systemPrompt =
    'You translate chat messages. Output only the translated text. No quotes, no JSON, no labels, no explanation.';
  const userPrompt = `Target language (BCP-47): ${target}\n\nTranslate this message:\n\n${q}`;
  const data = await deepSeekCall({
    key,
    model,
    systemPrompt,
    userPrompt,
    withJsonResponseFormat: false,
  });
  const raw = data?.choices?.[0]?.message?.content;
  if (typeof raw !== 'string') return '';
  return stripMarkdownFences(raw).trim() || '';
}

async function requestDeepSeek({ key, model, systemPrompt, userPrompt }) {
  try {
    return await deepSeekCall({
      key,
      model,
      systemPrompt,
      userPrompt,
      withJsonResponseFormat: true,
    });
  } catch (e) {
    const msg = String(e?.message || '').toLowerCase();
    if (
      msg.includes('response_format') ||
      msg.includes('json_schema') ||
      msg.includes('json mode') ||
      msg.includes('invalid_parameter')
    ) {
      return deepSeekCall({
        key,
        model,
        systemPrompt,
        userPrompt,
        withJsonResponseFormat: false,
      });
    }
    throw e;
  }
}

async function deepSeekCall({ key, model, systemPrompt, userPrompt, withJsonResponseFormat }) {
  const timeoutMs = getServerEnv().deepseek.timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const reqBody = {
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };
    if (withJsonResponseFormat) {
      reqBody.response_format = { type: 'json_object' };
    }

    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
      body: JSON.stringify(reqBody),
    });
    const textBody = await res.text();
    let data = {};
    try {
      data = textBody.trim() ? JSON.parse(textBody) : {};
    } catch {
      const err = new Error(`deepseek_non_json_http_${res.status}`);
      err.code = 'UPSTREAM';
      throw err;
    }
    if (!res.ok) {
      const upstreamMsg = data?.error?.message || textBody.slice(0, 200) || `HTTP ${res.status}`;
      const low = String(upstreamMsg).toLowerCase();
      const isBadKey =
        res.status === 401 ||
        res.status === 403 ||
        /\bapi\s*key\b|\binvalid\b.*\bkey\b|\bauthentication\b|\bunauthorized\b|\bincorrect\b.*\bkey\b/.test(
          low
        );
      const err = new Error(String(upstreamMsg));
      err.code = isBadKey ? 'TRANSLATE_BAD_KEY' : 'UPSTREAM';
      throw err;
    }
    return data;
  } catch (e) {
    if (e?.name === 'AbortError') {
      const err = new Error(`deepseek_timeout_${timeoutMs}ms`);
      err.code = 'UPSTREAM';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { translateText, translateTextDeepSeekOnly };
