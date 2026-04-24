const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, one, q } = require('../db');

async function main() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const roleRaw = String(process.argv[3] || 'admin').trim().toLowerCase();
  const role = roleRaw === 'superadmin' ? 'superadmin' : 'admin';
  if (!email) {
    throw new Error('Usage: npm run admin:seed -- <email> [admin|superadmin]');
  }
  await initDb();
  const user = await one('SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1', [email]);
  if (!user?.id) {
    throw new Error(`No user found with email: ${email}`);
  }
  await q(
    `INSERT INTO user_roles (user_id, role, granted_by, granted_at)
     VALUES (?, ?, NULL, ?)
     ON CONFLICT (user_id, role) DO UPDATE SET granted_at = EXCLUDED.granted_at`,
    [user.id, role, Date.now()]
  );
  console.log(`Seeded ${role} role for ${email} (${user.id})`);
}

main().catch((err) => {
  console.error('[seed-admin] failed', err.message || err);
  process.exit(1);
});
