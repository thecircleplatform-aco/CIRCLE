/**
 * Apply PostgreSQL DDL from `db.js` → `runMigrations()` (idempotent `CREATE TABLE IF NOT EXISTS`, etc.).
 *
 * Local:  cd server && npm run migrate
 * Fly:    release_command in fly.toml runs this before new machines take traffic.
 *
 * Requires DATABASE_URL (and optional SSL the same as production).
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('../db');

async function main() {
  const out = await initDb();
  if (out && typeof out.end === 'function') {
    await out.end();
    console.log('[migrate] PostgreSQL schema migrations finished.');
  } else {
    console.log('[migrate] SQLite schema migrations finished.');
  }
}

main().catch((e) => {
  console.error('[migrate] failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
