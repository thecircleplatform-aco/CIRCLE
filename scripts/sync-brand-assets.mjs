/**
 * Sync flat repo `brand/` → client bundle + status page static files.
 * Run from repo root: npm run brand:sync
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const brandDir = path.join(root, 'brand');
const clientBrand = path.join(root, 'client', 'assets', 'brand');
const clientPublic = path.join(root, 'client', 'public');
const statusPublic = path.join(root, 'server', 'status-public');

const FLAT_FILES = [
  'logo.svg',
  'circle-logo.svg',
  'circle-icon.svg',
  'mascot.png',
  'mascot-processing.gif',
  'status-mascot.png',
  'mascot-demo.png',
];

const STATUS_FILES = ['mascot.png', 'mascot-demo.png'];

function copyIfExists(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return true;
}

function main() {
  if (!fs.existsSync(brandDir)) {
    console.error('Missing brand/ at repo root.');
    process.exit(1);
  }

  fs.mkdirSync(clientBrand, { recursive: true });
  fs.mkdirSync(statusPublic, { recursive: true });

  let n = 0;
  for (const name of FLAT_FILES) {
    if (copyIfExists(path.join(brandDir, name), path.join(clientBrand, name))) n += 1;
  }
  for (const name of STATUS_FILES) {
    if (copyIfExists(path.join(brandDir, name), path.join(statusPublic, name))) n += 1;
  }
  if (copyIfExists(path.join(brandDir, 'circle-icon.svg'), path.join(clientPublic, 'circle-icon.svg'))) {
    n += 1;
  }

  const composerReadme = path.join(brandDir, 'composer', 'README.md');
  if (copyIfExists(composerReadme, path.join(clientBrand, 'composer', 'README.md'))) {
    n += 1;
  }

  console.log(
    `brand:sync — ${n} file(s) → client/assets/brand/, client/public/, server/status-public/`
  );
}

main();
