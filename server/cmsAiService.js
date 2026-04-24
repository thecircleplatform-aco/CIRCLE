/**
 * Admin CMS helpers: generate blog body HTML via DeepSeek (same API key as translation).
 * Keeps keys on the server; never sent to the client.
 */

const { getServerEnv } = require('./envConfig');

const MAX_DRAFT_CHARS = 14_000;
const MAX_CONTEXT_CHARS = 400;

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function stripMarkdownFences(s) {
  let t = String(s).replace(/^\uFEFF/, '').trim();
  const fence = t.match(/^```(?:json|html)?\s*([\s\S]*?)\s*```$/i);
  if (fence) return fence[1].trim();
  return t;
}

function extractHtmlFromAssistantContent(content) {
  if (typeof content !== 'string') return '';
  let t = stripMarkdownFences(content.trim());
  try {
    const o = JSON.parse(t);
    if (o && typeof o.html === 'string') return String(o.html).trim();
  } catch {
    /* fall through */
  }
  const fence = content.match(/```(?:html)?\s*([\s\S]*?)\s*```/i);
  if (fence?.[1]) return fence[1].trim();
  if (/<\s*p[\s>]/i.test(t) || /<\s*h[1-6][\s>]/i.test(t) || /<\s*ul[\s>]/i.test(t) || /<\s*ol[\s>]/i.test(t)) {
    return t;
  }
  return '';
}

async function deepSeekJsonChat({ key, model, systemPrompt, userPrompt, timeoutMs }) {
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
        /\bapi\s*key\b|\binvalid\b.*\bkey\b|\bauthentication\b|\bunauthorized\b/.test(low);
      const err = new Error(String(upstreamMsg));
      err.code = isBadKey ? 'CMS_AI_BAD_KEY' : 'UPSTREAM';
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

/**
 * @param {{ sourceText: string, title?: string, dek?: string, excerpt?: string }} input
 * @returns {Promise<string>} HTML fragment
 */
async function generateBlogPostHtmlFromDraft(input) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) {
    const err = new Error('CMS_AI_DISABLED');
    err.code = 'CMS_AI_DISABLED';
    throw err;
  }
  const model = ds.translateModel || 'deepseek-chat';
  const draft = String(input?.sourceText ?? '')
    .trim()
    .slice(0, MAX_DRAFT_CHARS);
  if (!draft) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const title = String(input?.title ?? '')
    .trim()
    .slice(0, MAX_CONTEXT_CHARS);
  const dek = String(input?.dek ?? '')
    .trim()
    .slice(0, MAX_CONTEXT_CHARS);
  const excerpt = String(input?.excerpt ?? '')
    .trim()
    .slice(0, MAX_CONTEXT_CHARS);

  const systemPrompt = [
    'You are an expert web editor. Convert the user draft into a single JSON object with one key "html" whose value is a string.',
    'The string must be an HTML fragment for article body content (not a full document): no <!DOCTYPE>, <html>, <head>, or <body> wrappers.',
    'Use semantic tags: <p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <a href="...">, <blockquote> when appropriate.',
    'Do not use <script>, <style>, <iframe>, inline event handlers (onclick etc.), or javascript: URLs.',
    'Write clear, publication-ready prose. Preserve facts from the draft; you may improve structure and headings.',
    'Return only valid JSON, no markdown fences, no commentary outside the JSON object.',
  ].join(' ');

  const userPrompt = [
    title ? `Working title: ${title}` : null,
    dek ? `Dek / subtitle: ${dek}` : null,
    excerpt ? `Excerpt (for tone): ${excerpt}` : null,
    'Draft / notes to turn into HTML:',
    draft,
  ]
    .filter(Boolean)
    .join('\n\n');

  let data;
  try {
    data = await deepSeekJsonChat({
      key,
      model,
      systemPrompt,
      userPrompt,
      timeoutMs: ds.timeoutMs || 20000,
    });
  } catch (e) {
    const msg = String(e?.message || '').toLowerCase();
    if (
      msg.includes('response_format') ||
      msg.includes('json_schema') ||
      msg.includes('json mode') ||
      msg.includes('invalid_parameter')
    ) {
      data = await deepSeekPlainThenParse({ key, model, systemPrompt, userPrompt, timeoutMs: ds.timeoutMs || 20000 });
    } else {
      throw e;
    }
  }

  const raw = data?.choices?.[0]?.message?.content;
  if (raw == null || (typeof raw === 'string' && !raw.trim())) {
    const err = new Error('deepseek_empty_content');
    err.code = 'UPSTREAM';
    throw err;
  }
  const html = extractHtmlFromAssistantContent(typeof raw === 'string' ? raw : '');
  if (!html) {
    const err = new Error('EMPTY_HTML');
    err.code = 'UPSTREAM';
    throw err;
  }
  return html;
}

/** Fallback when API rejects json_object mode. */
async function deepSeekPlainThenParse({ key, model, systemPrompt, userPrompt, timeoutMs }) {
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
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    const textBody = await res.text();
    const data = textBody.trim() ? JSON.parse(textBody) : {};
    if (!res.ok) {
      const err = new Error(data?.error?.message || textBody.slice(0, 200));
      err.code = 'UPSTREAM';
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { generateBlogPostHtmlFromDraft };
