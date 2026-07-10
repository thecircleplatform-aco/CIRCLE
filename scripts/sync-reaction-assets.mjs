/**
 * Download Noto Emoji Animation Lottie JSON → client/assets/reactions/
 * Source: https://googlefonts.github.io/noto-emoji-animation/ (Apache 2.0)
 * Run from repo root: npm run reactions:sync
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'client', 'assets', 'reactions');

const CODEPOINTS = [
  '2764',
  '1f525',
  '1f602',
  '1f44d',
  '1f62e',
  '1f64f',
  '1f389',
  '1f44f',
  '1f914',
  '1f62d',
  '1f44e',
  '1f92f',
  '1f621',
  '1f4af',
  '1f440',
  '1f970',
  '1f91d',
  '2728',
  '1f494',
  '1f929',
];

function notoUrl(codepoint) {
  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${codepoint}/lottie.json`;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  let ok = 0;
  for (const cp of CODEPOINTS) {
    const dest = path.join(outDir, `${cp}.json`);
    const res = await fetch(notoUrl(cp));
    if (!res.ok) {
      console.error(`reactions:sync — failed ${cp}: HTTP ${res.status}`);
      process.exitCode = 1;
      continue;
    }
    const json = await res.text();
    fs.writeFileSync(dest, json, 'utf8');
    ok += 1;
    console.log(`reactions:sync — ${cp}.json (${Math.round(json.length / 1024)} KB)`);
  }
  console.log(`reactions:sync — ${ok}/${CODEPOINTS.length} → client/assets/reactions/`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
