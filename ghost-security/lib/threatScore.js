/**
 * In-memory per-IP threat scores (swap for Redis in multi-node prod).
 */

const scores = new Map();

const DECAY_MS = 30 * 60 * 1000;

function getEntry(ip) {
  const now = Date.now();
  let e = scores.get(ip);
  if (!e || now > e.decayAt) {
    e = { score: 0, decayAt: now + DECAY_MS, updatedAt: now };
    scores.set(ip, e);
  }
  return e;
}

function addThreat(ip, points) {
  if (!ip || points <= 0) return 0;
  const e = getEntry(ip);
  e.score += points;
  e.updatedAt = Date.now();
  e.decayAt = Date.now() + DECAY_MS;
  return e.score;
}

function getScore(ip) {
  if (!ip) return 0;
  const e = scores.get(ip);
  if (!e || Date.now() > e.decayAt) return 0;
  return e.score;
}

function resetThreat(ip) {
  scores.delete(ip);
}

function listTopThreats(limit = 20) {
  const now = Date.now();
  const rows = [];
  for (const [ip, e] of scores.entries()) {
    if (now > e.decayAt) continue;
    rows.push({ ip, score: e.score, updatedAt: e.updatedAt });
  }
  rows.sort((a, b) => b.score - a.score);
  return rows.slice(0, limit);
}

module.exports = { addThreat, getScore, resetThreat, listTopThreats };
