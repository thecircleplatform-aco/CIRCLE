/**
 * Export Expo web build into Studio/runtime/preview/dist for packaged preview.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'Studio', 'runtime', 'preview', 'dist');

function main() {
  if (fs.existsSync(OUT)) {
    fs.rmSync(OUT, { recursive: true, force: true });
  }
  fs.mkdirSync(OUT, { recursive: true });

  const env = {
    ...process.env,
    EXPO_PUBLIC_CIRCLE_API_URL: 'http://localhost:3010',
    EXPO_PUBLIC_SOCKET_URL: 'http://localhost:3010',
    EXPO_PUBLIC_STUDIO_PREVIEW: '1',
  };

  const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const res = spawnSync(
    npx,
    ['expo', 'export', '--platform', 'web', '--output-dir', OUT],
    { cwd: path.join(ROOT, 'client'), env, stdio: 'inherit', shell: process.platform === 'win32' }
  );

  if (res.status !== 0) {
    console.error('[studio-preview] expo export failed — placeholder index.html kept');
    process.exit(res.status || 1);
  }
  console.log('[studio-preview] exported →', OUT);
}

main();
