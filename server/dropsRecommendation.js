/**
 * Lightweight Drops recommendation / topic / risk helpers ("Eddie-lite").
 * No external LLM calls — safe for high volume; optional hooks for future enrichment.
 */

const TOPIC_KEYWORDS = [
  ['music', ['music', 'song', 'album', 'concert', 'beat', 'audio']],
  ['gaming', ['game', 'gaming', 'xbox', 'playstation', 'steam', 'esports']],
  ['study', ['study', 'exam', 'school', 'homework', 'learn', 'course']],
  ['ai', ['ai', 'gpt', 'agent', 'llm', 'model', 'machine learning']],
  ['funny', ['meme', 'funny', 'lol', 'joke', 'lmao']],
  ['news', ['news', 'breaking', 'report', 'politics', 'world']],
  ['sports', ['sport', 'nba', 'nfl', 'soccer', 'match', 'team']],
  ['tech', ['code', 'dev', 'software', 'app', 'startup', 'hardware']],
  ['art', ['art', 'draw', 'design', 'photo', 'creative', 'film']],
  ['health', ['health', 'fitness', 'gym', 'mental', 'sleep', 'food']],
];

function normalizeTopic(topic) {
  return String(topic || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24);
}

function extractTopicsFromText(text, circleSlug) {
  const slug = normalizeTopic(circleSlug) || 'general';
  const t = String(text || '').toLowerCase();
  const out = new Set();
  for (const [topic, needles] of TOPIC_KEYWORDS) {
    if (needles.some((n) => t.includes(n))) out.add(topic);
  }
  if (out.size === 0) out.add(slug !== 'general' ? slug : 'general');
  return [...out];
}

function inferLegacyTopic(text, circleSlug) {
  const topics = extractTopicsFromText(text, circleSlug);
  return topics[0] || 'general';
}

/** Heuristic 0..1 scam/spam risk for queueing admin / AI review. */
function computeTextRiskScore(text) {
  const s = String(text || '').toLowerCase();
  if (!s.trim()) return 0.15;
  let score = 0;
  if (/\b(click here|free money|crypto giveaway|whatsapp|telegram)\b/i.test(s)) score += 0.35;
  if (/\b(verify your account|reset password|urgent)\b/i.test(s)) score += 0.2;
  if (s.length > 400 && (s.match(/http/g) || []).length >= 3) score += 0.15;
  if (/\b(viagra|casino|loan)\b/i.test(s)) score += 0.25;
  return Math.min(1, score);
}

function scorePersonalization(post, topicWeights, userLanguageCode) {
  const topics = Array.isArray(post.detectedTopics) ? post.detectedTopics : [];
  let w = 0.35;
  for (const topic of topics) {
    const nt = normalizeTopic(topic);
    w = Math.max(w, topicWeights.get(nt) || 0);
  }
  let langBoost = 0.92;
  if (userLanguageCode && post.languageCode && userLanguageCode === post.languageCode) langBoost = 1.08;
  return Math.min(2, w * langBoost);
}

function scoreFreshAuthor(authorPostCount) {
  const n = Number(authorPostCount) || 0;
  if (n <= 1) return 1.25;
  if (n <= 3) return 1.1;
  return 0.85;
}

module.exports = {
  normalizeTopic,
  extractTopicsFromText,
  inferLegacyTopic,
  computeTextRiskScore,
  scorePersonalization,
  scoreFreshAuthor,
};
