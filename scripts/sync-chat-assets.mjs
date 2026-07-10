/**
 * Sync flat repo `chat/` → client bundle assets.
 * Run from repo root: npm run chat:sync
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const chatDir = path.join(root, 'chat');
const clientChat = path.join(root, 'client', 'assets', 'chat');

const FLAT_FILES = ['message-send.wav', 'message-receive.wav'];

function copyIfExists(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return true;
}

function main() {
  if (!fs.existsSync(chatDir)) {
    console.error('Missing chat/ at repo root. Run: node ./scripts/generate-chat-sounds.mjs');
    process.exit(1);
  }

  fs.mkdirSync(clientChat, { recursive: true });
  let n = 0;
  for (const name of FLAT_FILES) {
    if (copyIfExists(path.join(chatDir, name), path.join(clientChat, name))) n += 1;
  }
  console.log(`chat:sync — ${n} file(s) → client/assets/chat/`);
  if (n < FLAT_FILES.length) {
    console.error('Some chat assets missing. Run: node ./scripts/generate-chat-sounds.mjs');
    process.exit(1);
  }
}

main();
