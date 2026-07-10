/**
 * Ensures `client/assets/chat/*.wav` exist before Metro starts.
 * Sources: repo `chat/` (after `npm run chat:sync`) or legacy `assets/sounds/`.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const clientRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.join(clientRoot, '..');
const destDir = path.join(clientRoot, 'assets', 'chat');

const PAIRS = [
  ['message-send.wav', 'send.wav'],
  ['message-receive.wav', 'receive.wav'],
];

function copy(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return true;
}

function main() {
  fs.mkdirSync(destDir, { recursive: true });
  let ok = 0;
  for (const [destName, legacyName] of PAIRS) {
    const dest = path.join(destDir, destName);
    if (fs.existsSync(dest)) {
      ok += 1;
      continue;
    }
    const fromChat = path.join(repoRoot, 'chat', destName);
    const fromLegacy = path.join(clientRoot, 'assets', 'sounds', legacyName);
    if (copy(fromChat, dest) || copy(fromLegacy, dest)) ok += 1;
  }
  if (ok < PAIRS.length) {
    console.warn(
      '[ensure-chat-assets] Missing chat WAVs. Run from repo root: npm run chat:sync'
    );
  }
}

main();
