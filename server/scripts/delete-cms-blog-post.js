/**
 * Delete a single CMS blog row by slug (super-admin UI uses the same DB path).
 *
 * Usage: node scripts/delete-cms-blog-post.js <slug>
 *    or: npm run admin:delete-blog-post -- <slug>
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb } = require('../db');
const adminService = require('../adminService');

async function main() {
  const slug = String(process.argv[2] || '').trim();
  if (!slug) {
    throw new Error('Usage: node scripts/delete-cms-blog-post.js <slug>');
  }
  await initDb();
  const out = await adminService.deleteCmsBlogPostAdmin(slug);
  if (out.deleted) {
    console.log(`Deleted cms_blog_posts slug=${slug}`);
  } else {
    console.log(`No row found for slug=${slug} (nothing deleted)`);
  }
}

main().catch((err) => {
  console.error('[delete-cms-blog-post]', err.message || err);
  process.exit(1);
});
