'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, many, one } = require('../db');

async function main() {
  await initDb();
  const cols = await many(
    `SELECT column_name FROM information_schema.columns
     WHERE table_name = 'messages' AND column_name IN ('voice_transcript_meta', 'voice_transcript')`
  );
  const clipTable = await one(
    `SELECT 1 AS ok FROM information_schema.tables WHERE table_name = 'voice_room_clips' LIMIT 1`
  );
  const userCols = await many(
    `SELECT column_name FROM information_schema.columns
     WHERE table_name = 'users' AND column_name LIKE 'voice_%'`
  );
  const msgColNames = cols.map((r) => r.column_name);
  const ok =
    msgColNames.includes('voice_transcript_meta') &&
    msgColNames.includes('voice_transcript') &&
    clipTable?.ok &&
    userCols.length >= 3;
  console.log('[verify] messages:', msgColNames.join(', ') || 'MISSING');
  console.log('[verify] voice_room_clips:', clipTable?.ok ? 'present' : 'MISSING');
  console.log('[verify] user voice prefs:', userCols.map((r) => r.column_name).join(', ') || 'MISSING');
  if (!ok) process.exit(1);
  console.log('[verify] voice transcription schema OK');
}

main().catch((e) => {
  console.error('[verify] failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
