/**
 * Production Expo web export for desktop bundles (native WebView2 + optional Electron).
 * Mirrors env setup from scripts/fly-deploy-web.ps1 — API URLs from client/fly.toml.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '..');
const clientDir = path.join(repoRoot, 'client');
const defaultTarget = path.join(clientDir, 'desktop-native', 'resources', 'web');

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
      const sm = line.match(/^\s*EXPO_PUBLIC_SOCKET_URL\s*=\s*(.+?)\s*$/);
      if (sm) env.EXPO_PUBLIC_SOCKET_URL = sm[1].trim().replace(/^["']|["']$/g, '');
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
/** Local API URL for desktop bundle — do not spread full .env (FORCE_LOCAL at build breaks export chunks). */
const desktopApiUrl =
  clientEnv.EXPO_PUBLIC_CIRCLE_API_URL || 'http://127.0.0.1:3009';
const desktopSocketUrl =
  clientEnv.EXPO_PUBLIC_SOCKET_URL || desktopApiUrl;
const buildEnv = {
  ...process.env,
  FLY_WEB_PRODUCTION_BUILD: '1',
  EXPO_PUBLIC_FORCE_LOCAL_API: 'false',
  EXPO_PUBLIC_CIRCLE_API_URL: desktopApiUrl,
  EXPO_PUBLIC_SOCKET_URL: desktopSocketUrl,
};

console.log('[desktop:bundle] Building Expo web (build:web:pwa)...');
console.log(`[desktop:bundle] EXPO_PUBLIC_CIRCLE_API_URL=${desktopApiUrl} (local dev, baked for circle.local)`);

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const exportStep = spawnSync(npmCmd, ['exec', 'expo', 'export', '--platform', 'web', '--clear'], {
  cwd: clientDir,
  env: buildEnv,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (exportStep.status !== 0) {
  process.exit(exportStep.status ?? 1);
}

const postbuild = spawnSync('node', ['./scripts/pwa-postbuild.js'], {
  cwd: clientDir,
  stdio: 'inherit',
});

if (postbuild.status !== 0) {
  process.exit(postbuild.status ?? 1);
}

const distDir = path.join(clientDir, 'dist');
const indexHtml = path.join(distDir, 'index.html');
if (!fs.existsSync(indexHtml)) {
  console.error('[desktop:bundle] Missing client/dist/index.html after build:web:pwa');
  process.exit(1);
}

console.log(`[desktop:bundle] Copying ${distDir} → ${targetDir}`);
rmDir(targetDir);
copyDir(distDir, targetDir);

// Keep portable desktop folders in sync when they already exist (out/Circle/Circle.exe).
const portableWebDirs = [
  path.join(clientDir, 'desktop-native', 'out', 'Circle', 'resources', 'web'),
  path.join(clientDir, 'desktop-native', 'out', 'resources', 'web'),
];
for (const portableWeb of portableWebDirs) {
  const portableRoot = path.dirname(path.dirname(portableWeb));
  if (!fs.existsSync(portableRoot)) continue;
  console.log(`[desktop:bundle] Syncing portable bundle → ${portableWeb}`);
  rmDir(portableWeb);
  copyDir(targetDir, portableWeb);
}

console.log('[desktop:bundle] Done.');
