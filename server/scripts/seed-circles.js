const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('../db');
const circleSpaceService = require('../circleSpaceService');

async function main() {
  await initDb();
  await circleSpaceService.seedCircles();
  console.log('[seed-circles] done: Hatchcore, ACO, SplshPro, Friends (+ main); legacy topic circles pruned)');
}

main().catch((err) => {
  console.error('[seed-circles] failed', err.message || err);
  process.exit(1);
});
