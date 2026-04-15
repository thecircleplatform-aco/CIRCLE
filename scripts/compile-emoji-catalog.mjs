/**
 * Reads pipe-delimited emoji rows and writes client/lib/chatEmojiCatalog.json
 * Run from repo root: node scripts/compile-emoji-catalog.mjs
 */
import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcPath = join(__dirname, '../client/lib/chatEmojiCatalog.source.txt');
const outPath = join(__dirname, '../client/lib/chatEmojiCatalog.json');

const src = fs.readFileSync(srcPath, 'utf8');
const rows = [];
const seen = new Set();

for (const line of src.split(/\n/)) {
  const t = line.trim();
  if (!t || t.startsWith('#')) continue;
  const p = t.indexOf('|');
  if (p <= 0) continue;
  const ch = t.slice(0, p).trim();
  const k = t.slice(p + 1).trim().toLowerCase();
  if (!ch || seen.has(ch)) continue;
  seen.add(ch);
  rows.push([ch, k]);
}

fs.writeFileSync(outPath, JSON.stringify(rows), 'utf8');
console.log('Wrote', outPath, rows.length, 'entries');
