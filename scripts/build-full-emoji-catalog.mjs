/**
 * Builds client/lib/chatEmojiCatalog.json (~3500+ entries) from Emojibase + skin tones.
 * Run from repo root: node scripts/build-full-emoji-catalog.mjs
 */
import fs from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, '../client/lib/chatEmojiCatalog.json');
const EMOJIBASE_URL = 'https://unpkg.com/emojibase-data@16.0.2/en/data.json';

/** Emojibase group id → stable pack key for category strip + scroll sections. */
const GROUP_KEYS = {
  0: 'smileys-emotion',
  1: 'people-body',
  3: 'animals-nature',
  4: 'food-drink',
  5: 'travel-places',
  6: 'activities',
  7: 'objects',
  8: 'symbols',
  9: 'flags',
};

function keywords(entry) {
  const parts = [entry.label, ...(entry.tags ?? [])].map((s) => String(s).toLowerCase().trim());
  return [...new Set(parts.filter(Boolean))].join(' ');
}

function addEntry(rows, seen, ch, k, g) {
  if (!ch || seen.has(ch)) return;
  seen.add(ch);
  rows.push([ch, k, g]);
}

const res = await fetch(EMOJIBASE_URL);
if (!res.ok) throw new Error(`Emojibase fetch failed: ${res.status}`);
const data = await res.json();

const rows = [];
const seen = new Set();

for (const entry of data) {
  const g = GROUP_KEYS[entry.group];
  if (!g || !entry.emoji) continue;
  const k = keywords(entry);
  addEntry(rows, seen, entry.emoji, k, g);
  if (Array.isArray(entry.skins)) {
    for (const skin of entry.skins) {
      if (skin.emoji) addEntry(rows, seen, skin.emoji, keywords(skin) || k, g);
    }
  }
}

fs.writeFileSync(outPath, JSON.stringify(rows), 'utf8');
console.log('Wrote', outPath, rows.length, 'emoji entries');
