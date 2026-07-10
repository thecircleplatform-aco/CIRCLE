const crypto = require('crypto');

const MAX_ENTRIES = 8000;

/** @type {Map<string, { translatedText: string, detectedSourceLanguage: string | null }>} */
const cache = new Map();

function cacheKey(text, targetLang) {
  const q = String(text ?? '').trim();
  const lang = String(targetLang ?? 'en').trim().toLowerCase();
  return crypto.createHash('sha256').update(`${lang}\0${q}`).digest('hex');
}

function get(text, targetLang) {
  const key = cacheKey(text, targetLang);
  const hit = cache.get(key);
  if (!hit) return null;
  cache.delete(key);
  cache.set(key, hit);
  return hit;
}

function set(text, targetLang, result) {
  const key = cacheKey(text, targetLang);
  if (cache.has(key)) cache.delete(key);
  cache.set(key, {
    translatedText: result.translatedText,
    detectedSourceLanguage: result.detectedSourceLanguage ?? null,
  });
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
}

module.exports = { get, set, cacheKey };
