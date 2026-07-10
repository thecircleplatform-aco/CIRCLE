/**
 * Production Expo web export for Circle Admin Secure desktop.
 * Same AdminWebDashboardScreen UI — skip login in v1 preview.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { patchAdminWebIndex } from './patch-admin-web-index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '..');
const clientDir = path.join(repoRoot, 'client');
const defaultTarget = path.join(clientDir, 'admin-secure-native', 'resources', 'web');

const targetArg = process.argv.find((a) => a.startsWith('--target='));
const targetDir = targetArg ? path.resolve(targetArg.slice('--target='.length)) : defaultTarget;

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

const flyEnv = readFlyTomlEnv();
const buildEnv = {
  ...process.env,
  FLY_WEB_PRODUCTION_BUILD: '1',
  EXPO_PUBLIC_FORCE_LOCAL_API: 'false',
  EXPO_PUBLIC_ADMIN_SECURE_APP: '1',
  EXPO_PUBLIC_ADMIN_SECURE_DESKTOP: '1',
  EXPO_PUBLIC_ADMIN_SKIP_AUTH: '1',
  ...flyEnv,
};

console.log('[admin-secure:bundle] Building AdminSecureApp web export...');
if (flyEnv.EXPO_PUBLIC_CIRCLE_API_URL) {
  console.log(`[admin-secure:bundle] EXPO_PUBLIC_CIRCLE_API_URL=${flyEnv.EXPO_PUBLIC_CIRCLE_API_URL}`);
}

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
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[admin-secure:bundle] Missing client/dist/index.html');
  process.exit(1);
}

console.log(`[admin-secure:bundle] Copying ${distDir} → ${targetDir}`);
rmDir(targetDir);
copyDir(distDir, targetDir);
patchAdminWebIndex(targetDir);

const serverSrc = path.join(repoRoot, 'admin-secure-server', 'serve.py');
const serverDest = path.join(clientDir, 'admin-secure-native', 'resources', 'server', 'serve.py');
fs.mkdirSync(path.dirname(serverDest), { recursive: true });
fs.copyFileSync(serverSrc, serverDest);
console.log(`[admin-secure:bundle] Python server → ${serverDest}`);

const portableWebDirs = [
  path.join(clientDir, 'admin-secure-native', 'out', 'CircleAdminSecure', 'resources', 'web'),
  path.join(clientDir, 'admin-secure-native', 'out', 'CircleAdminSecure', 'resources', 'server'),
];
const portableRoot = path.join(clientDir, 'admin-secure-native', 'out', 'CircleAdminSecure');
if (fs.existsSync(portableRoot)) {
  const portableWeb = portableWebDirs[0];
  const portableServer = portableWebDirs[1];
  console.log(`[admin-secure:bundle] Syncing portable bundle → ${portableWeb}`);
  rmDir(portableWeb);
  copyDir(targetDir, portableWeb);
  fs.mkdirSync(portableServer, { recursive: true });
  fs.copyFileSync(serverSrc, path.join(portableServer, 'serve.py'));
}

console.log('[admin-secure:bundle] Done.');
