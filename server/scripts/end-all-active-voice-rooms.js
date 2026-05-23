/**
 * Emergency: end every active voice/video room (sets ended_at + participant left_at).
 * Usage: cd server && node scripts/end-all-active-voice-rooms.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, many, q } = require('../db');

async function main() {
  await initDb();
  const now = Date.now();

  const rooms = await many(
    `SELECT id, title, COALESCE(kind, 'voice') AS kind, host_user_id, started_at
       FROM voice_rooms
      WHERE ended_at IS NULL
      ORDER BY started_at DESC`
  );

  if (!rooms.length) {
    console.log('[end-rooms] No active voice/video rooms.');
    return;
  }

  console.log(`[end-rooms] Ending ${rooms.length} active room(s):`);
  for (const r of rooms) {
    console.log(`  - ${r.id} (${r.kind}) ${r.title || 'Untitled'}`);
  }

  await q(
    `UPDATE voice_rooms SET ended_at = ? WHERE ended_at IS NULL`,
    [now]
  );
  await q(
    `UPDATE voice_room_participants SET left_at = ? WHERE left_at IS NULL`,
    [now]
  );

  try {
    await q(
      `UPDATE voice_realtime_sessions SET ended_at = NOW() WHERE ended_at IS NULL`
    );
  } catch {
    /* table may be absent on older DBs */
  }

  console.log(`[end-rooms] Done. ended_at=${now}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('[end-rooms] failed:', e);
    process.exit(1);
  });
