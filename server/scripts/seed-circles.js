const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('../db');
const circleSpaceService = require('../circleSpaceService');

async function main() {
  await initDb();
  await circleSpaceService.seedCircles();
  const { buildDiscoverCircleSeeds } = require('../data/exploreNetworkCatalog');
  const n = buildDiscoverCircleSeeds().length;
  console.log(`[seed-circles] done: main + ${n} discover circles (Splash Pro, ACO, Friends, countries & topics)`);
}

main().catch((err) => {
  console.error('[seed-circles] failed', err.message || err);
  process.exit(1);
});
