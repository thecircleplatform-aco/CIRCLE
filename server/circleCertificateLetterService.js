'use strict';

const { geminiGenerateOnce } = require('./aiCompanionGeminiService');

function safetyLabel(safety) {
  if (safety === '18plus') return '18+ content policy declared';
  if (safety === 'mature') return 'Mature themes declared';
  return 'Standard / all ages';
}

function buildTemplateLetter({ name, slug, info, about, safety, ghostEnabled }) {
  const handle = `@${String(slug || '').trim()}.circle`;
  const infoLine = String(info || '').trim();
  const aboutText = String(about || '').trim();
  const ghostLine = ghostEnabled
    ? 'Ghost security monitoring is active for this Circle.'
    : 'Ghost security is available on Circle for policy enforcement.';
  const paragraphs = [
    infoLine ||
      `${name} is authorized as a public Circle on Circle, discoverable in Explore at ${handle}.`,
    aboutText ||
      'The Circle owner described this community for members who share its purpose and standards.',
    `${safetyLabel(safety)}. ${ghostLine}`,
    'ACO Network · Circle Platform issues this certificate. Circle admins operate day-to-day community leadership.',
  ].filter(Boolean);
  return {
    headline: 'Certificate of Authorization',
    summary: `${name} is certified as a public Circle on ACO Network · Circle Platform.`,
    paragraphs: paragraphs.slice(0, 4),
    tags: ['Public Circle', 'Circle Studio', ghostEnabled ? 'Ghost active' : 'Ghost ready'].filter(Boolean),
    aiGenerated: false,
  };
}

function parseJsonFromModel(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeLetter(parsed, fallback) {
  const headline = String(parsed?.headline || fallback.headline).trim().slice(0, 120) || fallback.headline;
  const summary = String(parsed?.summary || fallback.summary).trim().slice(0, 400) || fallback.summary;
  const paragraphs = Array.isArray(parsed?.paragraphs)
    ? parsed.paragraphs.map((p) => String(p).trim()).filter(Boolean).slice(0, 5)
    : fallback.paragraphs;
  const tags = Array.isArray(parsed?.tags)
    ? parsed.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
    : fallback.tags;
  if (!paragraphs.length) return { ...fallback, aiGenerated: true };
  return {
    headline,
    summary,
    paragraphs,
    tags,
    aiGenerated: true,
  };
}

async function generateStudioCertificateLetter({
  name,
  slug,
  info,
  about,
  safety = 'standard',
  ghostEnabled = true,
} = {}) {
  const safeName = String(name || 'Circle').trim().slice(0, 120) || 'Circle';
  const safeSlug = String(slug || '').trim().slice(0, 48);
  const fallback = buildTemplateLetter({
    name: safeName,
    slug: safeSlug,
    info,
    about,
    safety,
    ghostEnabled,
  });

  try {
    const raw = await geminiGenerateOnce({
      systemInstruction:
        'You write official public-Circle certificates for ACO Network · Circle Platform. ' +
        'Use only facts provided by the creator. Do NOT invent member counts, dates, or awards. ' +
        'Do NOT mention liability percentages, responsibility splits, or personal founder/co-founder names. ' +
        'Signatories are always ACO Network and Circle Platform as organizations. ' +
        'Mention Ghost security when enabled. Keep tone formal but warm. ' +
        'Return ONLY valid JSON with keys: headline (string), summary (string), paragraphs (array of 2-4 strings), tags (array of 2-5 short strings).',
      userMessage: [
        `Circle name: ${safeName}`,
        `Handle: @${safeSlug}.circle`,
        `Info line: ${String(info || '').trim() || '(none)'}`,
        `About: ${String(about || '').trim() || '(none)'}`,
        `Safety mode: ${safetyLabel(safety)}`,
        `Ghost enabled: ${ghostEnabled ? 'yes' : 'no'}`,
      ].join('\n'),
      temperature: 0.55,
      maxOutputTokens: 1200,
      timeoutMs: 20000,
    });
    const parsed = parseJsonFromModel(raw);
    if (parsed) return normalizeLetter(parsed, fallback);
  } catch (e) {
    console.warn('[certificate ai]', e?.message || e);
  }
  return fallback;
}

module.exports = {
  generateStudioCertificateLetter,
  buildTemplateLetter,
};
