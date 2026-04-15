const crypto = require('crypto');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { initDb, one, q, getPool } = require('../db');

async function main() {
  await initDb();
  const circle = await one(
    'SELECT id, chat_id, title FROM circles ORDER BY member_count DESC, sort_order ASC LIMIT 1',
    []
  );
  const user = await one('SELECT id FROM users ORDER BY created_at DESC LIMIT 1', []);
  if (!circle || !user) {
    console.log('seed skipped: missing circle or user');
    return;
  }
  const id = `msg-${crypto.randomUUID()}`;
  const now = Date.now();
  await q(
    "INSERT INTO messages (id, chat_id, sender_id, type, media_url, mime_type, duration_ms, created_at, status) VALUES (?, ?, ?, 'voice', ?, 'audio/webm', 12000, ?, 'sent')",
    [id, circle.chat_id, user.id, 'https://example.com/seed-voice.webm', now]
  );
  console.log(`seeded voice activity in ${circle.title} (${circle.chat_id})`);
}

main().catch((err) => {
  console.error('[seed-voice-room-activity] failed', err);
  process.exit(1);
});

process.on('beforeExit', async () => {
  const pool = getPool();
  if (pool) {
    await pool.end().catch(() => {});
  }
});
