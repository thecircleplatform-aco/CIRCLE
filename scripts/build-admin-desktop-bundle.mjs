/**
 * Production Expo web export for Circle Admin desktop (native WebView2).
 * Builds AdminApp with EXPO_PUBLIC_ADMIN_APP=1 and EXPO_PUBLIC_ADMIN_DESKTOP=1.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { patchAdminWebIndex } from './patch-admin-web-index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '..');
const clientDir = path.join(repoRoot, 'client');
const defaultTarget = path.join(clientDir, 'admin-native', 'resources', 'web');

const targetArg = process.argv.find((a) => a.startsWith('--target='));
const targetDir = targetArg ? path.resolve(targetArg.slice('--target='.length)) : defaultTarget;

function readClientDotEnv() {
  const env = {};
  for (const name of ['.env.dev', '.env']) {
    const envPath = path.join(clientDir, name);
    if (!fs.existsSync(envPath)) continue;
    const text = fs.readFileSync(envPath, 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*EXPO_PUBLIC_CIRCLE_API_URL\s*=\s*(.+?)\s*$/);
      if (m) env.EXPO_PUBLIC_CIRCLE_API_URL = m[1].trim().replace(/^["']|["']$/g, '');
    }
    if (env.EXPO_PUBLIC_CIRCLE_API_URL) break;
  }
  return env;
}

function readFlyTomlEnv() {
  const tomlPath = path.join(clientDir, 'fly.toml');
  if (!fs.existsSync(tomlPath)) return {};
  const toml = fs.readFileSync(tomlPath, 'utf8');
  const env = {};
  const apiMatch = toml.match(/EXPO_PUBLIC_CIRCLE_API_URL\s*=\s*"([^"]+)"/);
  if (apiMatch) env.EXPO_PUBLIC_CIRCLE_API_URL = apiMatch[1];
  const voiceMatch = toml.match(/EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL\s*=\s*"([^"]*)"/);
  if (voiceMatch) env.EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL = voiceMatch[1];
  return env;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(srcPath, destPath);
    else fs.copyFileSync(srcPath, destPath);
  }
}

function rmDir(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

const clientEnv = readClientDotEnv();
const flyEnv = readFlyTomlEnv();
const adminApiUrl =
  clientEnv.EXPO_PUBLIC_CIRCLE_API_URL || flyEnv.EXPO_PUBLIC_CIRCLE_API_URL || 'http://127.0.0.1:3009';
const buildEnv = {
  ...process.env,
  FLY_WEB_PRODUCTION_BUILD: '1',
  EXPO_PUBLIC_FORCE_LOCAL_API: 'false',
  EXPO_PUBLIC_ADMIN_APP: '1',
  EXPO_PUBLIC_ADMIN_DESKTOP: '1',
  ...flyEnv,
  EXPO_PUBLIC_CIRCLE_API_URL: adminApiUrl,
};

console.log('[admin:bundle] Building AdminApp web export (build:web:pwa)...');
console.log(`[admin:bundle] EXPO_PUBLIC_CIRCLE_API_URL=${adminApiUrl}`);

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const build = spawnSync(npmCmd, ['run', 'build:web:pwa'], {
  cwd: clientDir,
  env: buildEnv,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

const distDir = path.join(clientDir, 'dist');
const indexHtml = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtml)) {
  console.error('[admin:bundle] Missing client/dist/index.html after build:web:pwa');
  process.exit(1);
}

console.log(`[admin:bundle] Copying ${distDir} → ${targetDir}`);
rmDir(targetDir);
copyDir(distDir, targetDir);
patchAdminWebIndex(targetDir);

const portableWebDirs = [
  path.join(clientDir, 'admin-native', 'out', 'CircleAdmin', 'resources', 'web'),
  path.join(clientDir, 'admin-native', 'out', 'resources', 'web'),
];
for (const portableWeb of portableWebDirs) {
  const portableRoot = path.dirname(path.dirname(portableWeb));
  if (!fs.existsSync(portableRoot)) continue;
  console.log(`[admin:bundle] Syncing portable bundle → ${portableWeb}`);
  rmDir(portableWeb);
  copyDir(targetDir, portableWeb);
}

console.log('[admin:bundle] Done.');
