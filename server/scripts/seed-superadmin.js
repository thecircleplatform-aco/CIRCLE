const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, one, q } = require('../db');

async function main() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Usage: npm run admin:seed-superadmin -- <email>');
  }
  await initDb();
  const user = await one('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
  if (!user?.id) {
    throw new Error(`No user found with email: ${email}`);
  }
  await q(
    `INSERT INTO user_roles (user_id, role, granted_by, granted_at)
     VALUES (?, 'superadmin', NULL, ?)
     ON CONFLICT (user_id, role) DO UPDATE SET granted_at = EXCLUDED.granted_at`,
    [user.id, Date.now()]
  );
  console.log(`Seeded superadmin role for ${email} (${user.id})`);
}

main().catch((err) => {
  console.error('[seed-superadmin] failed', err.message || err);
  process.exit(1);
});
