/**
 * One-shot: copy data from server/data/circle.sqlite into PostgreSQL (DATABASE_URL).
 * From server/:  npm run migrate:sqlite
 */

const path = require('path');
const fs = require('fs');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, q, getPool } = require('../db');

const SQLITE_PATH = path.join(__dirname, '..', 'data', 'circle.sqlite');

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error('Set DATABASE_URL (e.g. Neon) in server/.env');
    process.exit(1);
  }
  if (!fs.existsSync(SQLITE_PATH)) {
    console.error('No SQLite file at', SQLITE_PATH);
    process.exit(1);
  }

  const Database = require('better-sqlite3');
  const sqlite = new Database(SQLITE_PATH, { readonly: true });

  await initDb();

  console.log('[migrate] chats…');
  for (const row of sqlite.prepare('SELECT * FROM chats').all()) {
    await q(
      `INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`,
      [row.id, row.title, row.created_at]
    );
  }

  console.log('[migrate] users…');
  for (const row of sqlite.prepare('SELECT * FROM users').all()) {
    await q(
      `INSERT INTO users (
        id, display_name, created_at, circle_id, email, password_hash, is_verified,
        email_verify_token, email_verify_expires
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        circle_id = COALESCE(EXCLUDED.circle_id, users.circle_id),
        email = COALESCE(EXCLUDED.email, users.email),
        password_hash = COALESCE(EXCLUDED.password_hash, users.password_hash),
        is_verified = EXCLUDED.is_verified`,
      [
        row.id,
        row.display_name,
        row.created_at,
        row.circle_id ?? null,
        row.email ?? null,
        row.password_hash ?? null,
        row.is_verified != null ? Number(row.is_verified) : 0,
        row.email_verify_token ?? null,
        row.email_verify_expires ?? null,
      ]
    );
  }

  console.log('[migrate] chat_members…');
  for (const row of sqlite.prepare('SELECT * FROM chat_members').all()) {
    await q(
      `INSERT INTO chat_members (chat_id, user_id, joined_at) VALUES (?, ?, ?)
       ON CONFLICT (chat_id, user_id) DO NOTHING`,
      [row.chat_id, row.user_id, row.joined_at]
    );
  }

  console.log('[migrate] messages…');
  const msgRows = sqlite.prepare('SELECT * FROM messages').all();
  const batch = 80;
  for (let i = 0; i < msgRows.length; i += batch) {
    const slice = msgRows.slice(i, i + batch);
    for (const row of slice) {
      await q(
        `INSERT INTO messages (
          id, chat_id, sender_id, type, text, media_url, thumbnail_url,
          duration_ms, mime_type, width, height, inline_audio_base64,
          client_upload_id, status, created_at, reply_to_message_id, reply_to_snapshot, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO NOTHING`,
        [
          row.id,
          row.chat_id,
          row.sender_id,
          row.type,
          row.text ?? null,
          row.media_url ?? null,
          row.thumbnail_url ?? null,
          row.duration_ms ?? null,
          row.mime_type ?? null,
          row.width ?? null,
          row.height ?? null,
          row.inline_audio_base64 ?? null,
          row.client_upload_id ?? null,
          row.status ?? 'sent',
          row.created_at,
          row.reply_to_message_id ?? null,
          row.reply_to_snapshot ?? null,
          row.deleted_at ?? null,
        ]
      );
    }
    process.stdout.write(`\r[migrate] messages ${Math.min(i + batch, msgRows.length)}/${msgRows.length}`);
  }
  console.log('');

  const rt = sqlite
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='refresh_tokens'")
    .get();
  if (rt) {
    console.log('[migrate] refresh_tokens…');
    for (const row of sqlite.prepare('SELECT * FROM refresh_tokens').all()) {
      await q(
        `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (id) DO NOTHING`,
        [row.id, row.user_id, row.token_hash, row.expires_at, row.created_at]
      );
    }
  }

  sqlite.close();
  const pool = getPool();
  if (pool) await pool.end();
  console.log('[migrate] done.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
