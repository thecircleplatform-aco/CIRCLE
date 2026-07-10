/**
 * Uploads the bundled Mart mini-circle covers to R2 and writes the resulting
 * public URLs into the catalog DB (banner_url + icon_url per kind).
 *
 * After this runs, covers are the source of truth in the DB and can be swapped
 * from the admin panel (PUT /admin/circle-catalog/:itemId with a new bannerUrl).
 * The bundled client .webp files remain only as an offline fallback.
 *
 * Run: node server/scripts/upload-mart-covers.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { initDb } = require('../db');
const r2 = require('../r2Presign');
const circleCatalogService = require('../circleCatalogService');

/** kind -> bundled cover filename (client/assets/mart). */
const COVERS = {
  save_messages: 'save-messages-cover.webp',
  pinned_messages: 'pinned-messages-cover.webp',
  rivenn_ai: 'rivenn-ai-cover.webp',
  ghost_security: 'ghost-security-cover.webp',
  ai_support: 'ai-support-cover.webp',
  translator: 'translator-cover.webp',
  web_console: 'web-console-cover.webp',
  family: 'family-cover.webp',
  class_study: 'class-study-cover.webp',
  circle_notes: 'circle-notes-cover.webp',
  smart_reminders: 'smart-reminders-cover.webp',
};

const ASSET_DIR = path.join(__dirname, '..', '..', 'client', 'assets', 'mart');

/** Stable content hash so re-runs reuse the same key when the image is unchanged. */
function shortHash(buf) {
  return crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
}

async function main() {
  if (!r2.isR2Configured()) {
    console.error('[mart-covers] R2 is not configured (need all five R2_* env vars). Aborting.');
    process.exit(1);
  }

  await initDb();
  const publicBase = r2.getNormalizedR2PublicBase();
  console.log(`[mart-covers] R2 public base: ${publicBase}`);

  let ok = 0;
  for (const [kind, file] of Object.entries(COVERS)) {
    const filePath = path.join(ASSET_DIR, file);
    if (!fs.existsSync(filePath)) {
      console.warn(`[mart-covers] SKIP ${kind}: missing ${filePath}`);
      continue;
    }
    const body = fs.readFileSync(filePath);
    const key = `mart-covers/${kind}-${shortHash(body)}.webp`;
    await r2.uploadObjectBytes({ key, contentType: 'image/webp', body });
    const url = `${publicBase}/${key}`;
    await circleCatalogService.setCatalogCoverByKind(kind, url);
    console.log(`[mart-covers] ${kind} -> ${url}`);
    ok += 1;
  }

  console.log(`[mart-covers] done: ${ok}/${Object.keys(COVERS).length} covers uploaded + saved to catalog.`);
  process.exit(0);
}

main().catch((e) => {
  console.error('[mart-covers] failed:', e);
  process.exit(1);
});
