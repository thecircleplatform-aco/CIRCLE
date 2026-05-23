const crypto = require('crypto');
const { one } = require('./db');

function randomNineDigits() {
  return String(crypto.randomInt(100_000_000, 1_000_000_000));
}

async function allocatePrivateCircleCommunityId(maxAttempts = 48) {
  for (let i = 0; i < maxAttempts; i += 1) {
    const id = `PC${randomNineDigits()}`;
    const row = await one('SELECT 1 AS ok FROM private_circles WHERE community_circle_id = ?', [id]);
    if (!row) return id;
  }
  const err = new Error('PRIVATE_CIRCLE_ID_EXHAUSTED');
  err.code = 'PRIVATE_CIRCLE_ID_EXHAUSTED';
  throw err;
}

module.exports = { allocatePrivateCircleCommunityId };
