#!/usr/bin/env node
/**
 * Ensures the Circle Official publisher account exists and backfills Mart catalog publisher fields.
 * Run: node server/scripts/seed-circle-official.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('../db');
const circleCatalogService = require('../circleCatalogService');
const {
  ensureOfficialPublisherAccount,
  CIRCLE_OFFICIAL_EMAIL,
  CIRCLE_OFFICIAL_PASSWORD,
  CIRCLE_OFFICIAL_DISPLAY,
} = require('../officialPublisherService');

async function main() {
  await initDb();
  await circleCatalogService.ensureCircleCatalogSchema();
  const account = await ensureOfficialPublisherAccount();
  const items = await circleCatalogService.listPublishedCatalog();

  console.log('\n=== Circle Official publisher ===');
  console.log(`Display name: ${CIRCLE_OFFICIAL_DISPLAY}`);
  console.log(`User ID:      ${account.userId}`);
  console.log(`Circle ID:    ${account.circleId || '(pending)'}`);
  console.log(`Email:        ${CIRCLE_OFFICIAL_EMAIL}`);
  console.log(`Password:     ${CIRCLE_OFFICIAL_PASSWORD}`);
  console.log(`Account:      ${account.created ? 'created' : 'updated'}`);
  console.log(`Mart items:   ${items.length} published mini-circles`);
  console.log('\nSign in on mobile or web with the email and password above.\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
