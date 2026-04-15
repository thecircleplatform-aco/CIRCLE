const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, one, getPool } = require('../db');
const circleSpaceService = require('../circleSpaceService');

async function main() {
  await initDb();
  const user = await one('SELECT id FROM users ORDER BY created_at DESC LIMIT 1', []);
  if (!user?.id) {
    console.log('no user found');
    return;
  }
  const room = await circleSpaceService.startVoiceRoom(user.id, 'main');
  console.log(`voice room active: ${room.roomId} (${room.title})`);
}

main()
  .catch((e) => {
    console.error('[start-voice-room-session] failed', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    const pool = getPool();
    if (pool) await pool.end().catch(() => {});
  });
