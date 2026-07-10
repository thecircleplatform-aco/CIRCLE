/**
 * Routes AI jobs between local sidecar and DeepSeek under policy rules.
 */

const localAi = require('./localAiClient');
const aiPolicy = require('./aiPolicy');
const translationCache = require('./translationCache');
const { getServerEnv } = require('./envConfig');
const dropsRecommendation = require('./dropsRecommendation');

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

async function deepSeekJson({ systemPrompt, userPrompt, timeoutMs }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) {
    const err = new Error('DEEPSEEK_NOT_CONFIGURED');
    err.code = 'DEEPSEEK_NOT_CONFIGURED';
    throw err;
  }
  const ms = timeoutMs ?? ds.timeoutMs ?? 20000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: ds.companionModel || 'deepseek-chat',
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
      const err = new Error('deepseek_non_json');
      err.code = 'DEEPSEEK_BAD_RESPONSE';
      throw err;
    }
    if (!res.ok) {
      const err = new Error(data?.error?.message || `deepseek_http_${res.status}`);
      err.code = 'DEEPSEEK_HTTP';
      throw err;
    }
    const content = data?.choices?.[0]?.message?.content;
    return typeof content === 'string' ? content.trim() : '';
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonFromText(raw) {
  const text = String(raw || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function translate({ text, targetLang, forceDeepSeek = false, autoBulk = false }) {
  const q = String(text ?? '').trim();
  const lang = String(targetLang ?? 'en').trim();
  if (!q) {
    return { translatedText: '', detectedSourceLanguage: null, provider: 'noop' };
  }

  if (!forceDeepSeek) {
    const cached = translationCache.get(q, lang);
    if (cached) {
      return { ...cached, provider: 'cache' };
    }
  }

  const env = getServerEnv();
  const tryLocal =
    !forceDeepSeek &&
    env.circleAi?.translateUseLocal === true &&
    localAi.isConfigured();

  if (tryLocal) {
    try {
      const out = await localAi.translate({ text: q, targetLang: lang });
      if (out?.ok && typeof out.translatedText === 'string' && out.translatedText.trim()) {
        const result = {
          translatedText: out.translatedText,
          detectedSourceLanguage: out.detectedSourceLanguage ?? null,
          provider: out.cached ? 'local_nllb_cache' : 'local_nllb',
        };
        translationCache.set(q, lang, result);
        return result;
      }
    } catch (e) {
      console.warn('[aiRouter translate local]', e instanceof Error ? e.message : e);
    }
  }

  const translateService = require('./translateService');
  const out = await translateService.translateTextDeepSeekOnly({ text: q, targetLang: lang });
  const result = { ...out, provider: 'deepseek' };
  translationCache.set(q, lang, result);
  return result;
}

/** Translate many strings in parallel (auto-translate). Uses cache + DeepSeek by default. */
async function translateBatch({ items, targetLang }) {
  const lang = String(targetLang ?? 'en').trim();
  const list = Array.isArray(items) ? items : [];
  const capped = list.slice(0, 24);
  const concurrency = 6;
  const results = [];

  async function runOne(item) {
    const id = String(item?.id ?? '').trim();
    const text = String(item?.text ?? '').trim();
    if (!id || !text) return null;
    try {
      const out = await translate({ text, targetLang: lang, autoBulk: true });
      return {
        id,
        translatedText: out.translatedText,
        detectedSourceLanguage: out.detectedSourceLanguage ?? null,
        provider: out.provider,
      };
    } catch {
      return null;
    }
  }

  for (let i = 0; i < capped.length; i += concurrency) {
    const chunk = capped.slice(i, i + concurrency);
    const chunkOut = await Promise.all(chunk.map((item) => runOne(item)));
    for (const row of chunkOut) {
      if (row) results.push(row);
    }
  }

  return { results, targetLang: lang };
}

async function tagDrop({ text, circleSlug }) {
  const heuristic = dropsRecommendation.extractTopicsFromText(text, circleSlug);
  if (localAi.isConfigured()) {
    try {
      const out = await localAi.tagDrop({ text, circleSlug });
      if (out?.ok && Array.isArray(out.topics) && out.topics.length) {
        return { topics: out.topics, provider: 'local_qwen', heuristic };
      }
    } catch (e) {
      console.warn('[aiRouter tagDrop local]', e instanceof Error ? e.message : e);
    }
  }
  return { topics: heuristic, provider: 'heuristic', heuristic };
}

async function suggestAudience({ caption, tags = [], topics = [] }) {
  let parsed = null;
  let provider = 'heuristic';
  let rationale = 'Matched interest tags from your caption.';
  let suggestedMode = 'promote';

  if (localAi.isConfigured()) {
    try {
      const out = await localAi.suggestAudience({ caption, tags, topics });
      if (out?.ok) {
        parsed = out;
        provider = 'local_qwen';
        if (out.suggestedMode === 'restrict' || out.suggestedMode === 'promote') {
          suggestedMode = out.suggestedMode;
        }
        if (typeof out.rationale === 'string' && out.rationale.trim()) {
          rationale = out.rationale.trim().slice(0, 280);
        }
      }
    } catch (e) {
      console.warn('[aiRouter suggestAudience local]', e instanceof Error ? e.message : e);
    }
  }

  const captionTrim = String(caption || '').trim();
  const complex = captionTrim.length >= 120 || (Array.isArray(tags) && tags.length >= 4);
  let deepseekAdvice = null;
  if (complex) {
    try {
      const systemPrompt = [aiPolicy.policies.core(), aiPolicy.policies.drops()].join('\n\n');
      const userPrompt = [
        'Give ONE short creator tip (max 220 chars) for audience targeting.',
        'Return JSON: {"advice":"..."}',
        `Caption: ${captionTrim.slice(0, 600)}`,
        `Tags: ${(tags || []).join(', ') || 'none'}`,
        `Topics: ${(topics || []).join(', ') || 'general'}`,
      ].join('\n');
      const raw = await deepSeekJson({ systemPrompt, userPrompt, timeoutMs: 15000 });
      const tip = parseJsonFromText(raw);
      if (tip?.advice && String(tip.advice).trim()) {
        deepseekAdvice = String(tip.advice).trim().slice(0, 220);
      }
    } catch (e) {
      console.warn('[aiRouter suggestAudience deepseek tip]', e instanceof Error ? e.message : e);
    }
  }

  return {
    parsed,
    provider,
    suggestedMode,
    rationale,
    deepseekAdvice,
  };
}

async function scanImage({ imageUrl, imageBase64 }) {
  if (!localAi.isConfigured()) {
    return { action: 'allow', nsfwScore: 0, provider: 'none' };
  }
  try {
    const out = await localAi.scanImage({ imageUrl, imageBase64 });
    if (out?.ok) {
      return {
        action: out.action || 'allow',
        nsfwScore: Number(out.nsfwScore) || 0,
        labels: out.labels,
        provider: 'local_nsfw',
      };
    }
  } catch (e) {
    console.warn('[aiRouter scanImage local]', e instanceof Error ? e.message : e);
  }
  return { action: 'allow', nsfwScore: 0, provider: 'fallback_allow' };
}

module.exports = {
  translate,
  translateBatch,
  tagDrop,
  suggestAudience,
  scanImage,
  deepSeekJson,
};
