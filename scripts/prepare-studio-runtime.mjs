/**
 * Copies a slim server bundle into Studio/runtime/circle-server for packaged Electron builds.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'server');
const DEST = path.join(ROOT, 'Studio', 'runtime', 'circle-server');

const SKIP_DIRS = new Set(['node_modules', '.git', 'coverage', 'test', 'tests', '__tests__']);

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    const base = path.basename(src);
    if (SKIP_DIRS.has(base)) return;
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      copyRecursive(path.join(src, name), path.join(dest, name));
    }
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function main() {
  if (!fs.existsSync(path.join(SRC, 'server.js'))) {
    console.error('[studio-runtime] server/server.js not found');
    process.exit(1);
  }
  if (fs.existsSync(DEST)) {
    fs.rmSync(DEST, { recursive: true, force: true });
  }
  copyRecursive(SRC, DEST);
  console.log('[studio-runtime] copied server →', DEST);

  const pkgLock = path.join(SRC, 'package-lock.json');
  if (fs.existsSync(pkgLock)) {
    fs.copyFileSync(pkgLock, path.join(DEST, 'package-lock.json'));
  }

  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const install = spawnSync(npm, ['install', '--omit=dev'], {
    cwd: DEST,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (install.status !== 0) {
    console.warn('[studio-runtime] npm install returned', install.status);
  }
  console.log('[studio-runtime] ready');
}

main();
