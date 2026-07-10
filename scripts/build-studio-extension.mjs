/**
 * Copies Circle Studio VS Code extension into vendor/extensions for packaging.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'Studio', 'extension');
const DEST = path.join(ROOT, 'Studio', 'vendor', 'extensions', 'circle-studio');

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      if (name === 'node_modules') continue;
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function main() {
  if (!fs.existsSync(path.join(SRC, 'package.json'))) {
    console.error('[studio-extension] missing Studio/extension/package.json');
    process.exit(1);
  }
  if (fs.existsSync(DEST)) fs.rmSync(DEST, { recursive: true, force: true });
  copyRecursive(SRC, DEST);
  console.log('[studio-extension] copied →', DEST);
}

main();
