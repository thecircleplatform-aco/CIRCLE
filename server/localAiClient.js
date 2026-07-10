/**
 * HTTP client for the local circle-ai-models sidecar (Python FastAPI).
 */

const { getServerEnv } = require('./envConfig');

function baseUrl() {
  const url = String(getServerEnv().circleAi?.modelsUrl || '').trim().replace(/\/+$/, '');
  return url || null;
}

function isConfigured() {
  const env = getServerEnv().circleAi;
  if (env && env.enabled === false) return false;
  return Boolean(baseUrl());
}

async function postJson(path, body, { timeoutMs } = {}) {
  const root = baseUrl();
  if (!root) {
    const err = new Error('LOCAL_AI_NOT_CONFIGURED');
    err.code = 'LOCAL_AI_NOT_CONFIGURED';
    throw err;
  }
  const ms = timeoutMs ?? getServerEnv().circleAi?.timeoutMs ?? 120000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(`${root}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    });
    const raw = await res.text();
    let data = {};
    try {
      data = raw.trim() ? JSON.parse(raw) : {};
    } catch {
      const err = new Error(`local_ai_non_json_${res.status}`);
      err.code = 'LOCAL_AI_BAD_RESPONSE';
      throw err;
    }
    if (!res.ok) {
      const err = new Error(data?.detail || data?.error || `local_ai_http_${res.status}`);
      err.code = 'LOCAL_AI_HTTP';
      throw err;
    }
    return data;
  } catch (e) {
    if (e?.name === 'AbortError') {
      const err = new Error(`local_ai_timeout_${ms}ms`);
      err.code = 'LOCAL_AI_TIMEOUT';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function health() {
  const root = baseUrl();
  if (!root) return { ok: false, configured: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${root}/health`, { signal: controller.signal });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, configured: true, ...data };
  } catch {
    return { ok: false, configured: true };
  } finally {
    clearTimeout(timer);
  }
}

async function translate({ text, targetLang }) {
  return postJson('/translate', { text, targetLang });
}

async function tagDrop({ text, circleSlug }) {
  return postJson('/tag-drop', { text, circleSlug: circleSlug ?? null });
}

async function suggestAudience({ caption, tags, topics }) {
  return postJson('/suggest-audience', { caption, tags: tags ?? [], topics: topics ?? [] });
}

async function scanImage({ imageUrl, imageBase64 }) {
  return postJson('/scan-image', { imageUrl: imageUrl ?? null, imageBase64: imageBase64 ?? null }, {
    timeoutMs: 45000,
  });
}

module.exports = {
  baseUrl,
  isConfigured,
  health,
  translate,
  tagDrop,
  suggestAudience,
  scanImage,
};
