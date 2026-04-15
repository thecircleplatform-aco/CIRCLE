const crypto = require('crypto');
const { one } = require('./db');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function randomPrefix() {
  let a = LETTERS[crypto.randomInt(0, 26)];
  let b = LETTERS[crypto.randomInt(0, 26)];
  if (a === b) {
    b = LETTERS[(LETTERS.indexOf(a) + 1 + crypto.randomInt(0, 25)) % 26];
  }
  return a + b;
}

function randomNineDigits() {
  return String(crypto.randomInt(100_000_000, 1_000_000_000));
}

function isUglyDigitString(s) {
  if (/^(\d)\1{8}$/.test(s)) return true;
  if (s === '123456789' || s === '987654321') return true;
  if (/0123456789/.test(s)) return true;
  if (/9876543210/.test(s)) return true;
  if (/01234|12345|23456|34567|45678|56789/.test(s)) return true;
  if (/98765|87654|76543|65432|54321|43210/.test(s)) return true;
  const counts = {};
  for (const ch of s) counts[ch] = (counts[ch] || 0) + 1;
  if (Object.keys(counts).length <= 2) return true;
  if (Math.max(...Object.values(counts)) >= 7) return true;
  return false;
}

function generateCandidate() {
  const prefix = randomPrefix();
  let digits;
  let guard = 0;
  do {
    digits = randomNineDigits();
    guard += 1;
  } while (isUglyDigitString(digits) && guard < 80);
  return prefix + digits;
}

async function allocateCircleId(maxAttempts = 48) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const id = generateCandidate();
    const row = await one('SELECT 1 AS ok FROM users WHERE circle_id = ?', [id]);
    if (!row) return id;
  }
  const err = new Error('CIRCLE_ID_EXHAUSTED');
  err.code = 'CIRCLE_ID_EXHAUSTED';
  throw err;
}

module.exports = { allocateCircleId, generateCandidate, isUglyDigitString };
