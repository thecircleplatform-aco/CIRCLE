const adminService = require('./adminService');

const DEFAULT_LATIN_TERMS = [
  'fuck',
  'fucking',
  'fucker',
  'motherfucker',
  'shit',
  'bullshit',
  'bitch',
  'asshole',
  'cunt',
  'dickhead',
  'bastard',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'fag',
  'retard',
  'kys',
  'kill yourself',
  'racist',
  'racism',
  'nazi',
  'hitler',
  'kkk',
  'white power',
  'heil',
];

/** Matched on raw Unicode text (any language script). */
const DEFAULT_UNICODE_TERMS = [
  // Sinhala
  'හුත්ත',
  'පකය',
  'පයිය',
  'හුක',
  'ගොන්',
  'පුක',
  'කරන්නක්',
  // Tamil (common insults)
  'புண்ட',
  'ஓத்த',
  'நாயே',
  'போக்கு',
  // Hindi / Romanized
  'madarchod',
  'bhenchod',
  'chutiya',
  'gaandu',
  'randi',
  'harami',
  // Chinese
  '操你',
  '傻逼',
  '草泥马',
  '他妈',
  '去死',
  // Arabic romanized
  'kosomak',
  'sharmouta',
  // racism / hate (romanized & symbols)
  'kallu',
  'paki',
  'chink',
  'gook',
  'kike',
  'spic',
  'wetback',
  'raghead',
  'porch monkey',
  'coon',
];

let cachedLatin = null;
let cachedUnicode = null;
let cacheAt = 0;
const CACHE_MS = 60_000;

function normalizeLatin(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function compactUnicode(raw) {
  return String(raw || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, '');
}

async function loadTermSets() {
  const now = Date.now();
  if (cachedLatin && cachedUnicode && now - cacheAt < CACHE_MS) {
    return { latin: cachedLatin, unicode: cachedUnicode };
  }
  let extraLatin = [];
  let extraUnicode = [];
  try {
    const fromAdmin = await adminService.getConfig('moderation.profanityTerms', []);
    if (Array.isArray(fromAdmin)) {
      for (const t of fromAdmin) {
        const s = String(t || '').trim();
        if (s.length < 2) continue;
        if (/^[a-z0-9\s@$]+$/i.test(s)) extraLatin.push(s.toLowerCase());
        else extraUnicode.push(s);
      }
    }
    const byLang = await adminService.getConfig('moderation.profanityTermsByLang', null);
    if (byLang && typeof byLang === 'object') {
      for (const list of Object.values(byLang)) {
        if (!Array.isArray(list)) continue;
        for (const t of list) {
          const s = String(t || '').trim();
          if (s.length < 2) continue;
          if (/^[a-z0-9\s@$]+$/i.test(s)) extraLatin.push(s.toLowerCase());
          else extraUnicode.push(s);
        }
      }
    }
  } catch {
    /* defaults only */
  }
  cachedLatin = new Set([...DEFAULT_LATIN_TERMS, ...extraLatin]);
  cachedUnicode = new Set([...DEFAULT_UNICODE_TERMS, ...extraUnicode]);
  cacheAt = now;
  return { latin: cachedLatin, unicode: cachedUnicode };
}

function scanLatin(normalized, terms) {
  const tokens = new Set(normalized.split(' ').filter(Boolean));
  for (const term of terms) {
    if (!term) continue;
    if (term.includes(' ')) {
      if (normalized.includes(term)) return { flagged: true, term };
      continue;
    }
    if (tokens.has(term)) return { flagged: true, term };
    if (term.length >= 4 && normalized.includes(term)) return { flagged: true, term };
  }
  return { flagged: false };
}

function scanUnicode(compact, rawLower, terms) {
  for (const term of terms) {
    if (!term || term.length < 2) continue;
    const t = term.toLowerCase();
    if (compact.includes(t.replace(/\s+/g, '')) || rawLower.includes(t)) {
      return { flagged: true, term };
    }
  }
  return { flagged: false };
}

/**
 * Language-aware profanity / slur scan (Latin + Unicode scripts).
 * @returns {{ flagged: boolean, term?: string }}
 */
async function detectProfanity(text) {
  const raw = String(text || '');
  if (!raw.trim()) return { flagged: false };
  const { latin, unicode } = await loadTermSets();
  const normalized = normalizeLatin(raw);
  const hitLatin = scanLatin(normalized, latin);
  if (hitLatin.flagged) return hitLatin;
  const compact = compactUnicode(raw);
  const rawLower = raw.normalize('NFC').toLowerCase();
  return scanUnicode(compact, rawLower, unicode);
}

module.exports = { detectProfanity, normalizeLatin, compactUnicode };
