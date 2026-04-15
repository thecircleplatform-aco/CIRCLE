const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, q, getPool } = require('../db');

async function main() {
  await initDb();
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed SMALLINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed SMALLINT NOT NULL DEFAULT 1`);
  await q(`
    UPDATE users
    SET profile_completed = CASE
      WHEN (email IS NULL OR email = '' OR password_hash IS NULL OR password_hash = '' OR circle_id IS NULL OR circle_id = '') THEN 0
      ELSE 1
    END
  `);
  await q(`
    UPDATE users
    SET account_status = CASE
      WHEN profile_completed = 0 THEN 'pending_completion'
      ELSE 'active'
    END
  `);
  console.log('[migrate-auth-continuity] done');
  const pool = getPool();
  if (pool) await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
