/**
 * Fetches VS Code win32 archive (serve-web) or OpenVSCode Server (linux/mac).
 * Windows: https://update.code.visualstudio.com — real VS Code workbench via serve-web.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VENDOR = path.join(ROOT, 'Studio', 'vendor');

const VSCODE_VERSION = process.env.CIRCLE_STUDIO_VSCODE_VERSION || '1.96.2';
const OVS_VERSION = process.env.CIRCLE_STUDIO_OVS_VERSION || 'openvscode-server-v1.96.2';

async function download(url, dest) {
  console.log('[fetch-workbench] downloading', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  await pipeline(res.body, createWriteStream(dest));
}

function extractZip(zipPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  if (process.platform === 'win32') {
    execSync(
      `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force"`,
      { stdio: 'inherit' }
    );
  } else {
    execSync(`unzip -o "${zipPath}" -d "${destDir}"`, { stdio: 'inherit' });
  }
}

function extractTarGz(tarPath, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  execSync(`tar -xzf "${tarPath}" -C "${destDir}"`, { stdio: 'inherit' });
}

function findCodeCmd(root) {
  const candidates = [
    path.join(root, 'bin', 'code.cmd'),
    path.join(root, 'VSCode-win32-x64', 'bin', 'code.cmd'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

async function fetchWindows() {
  const dest = path.join(VENDOR, 'vscode');
  if (findCodeCmd(dest)) {
    console.log('[fetch-workbench] VS Code win32 already present');
    const patch = path.join(ROOT, 'scripts', 'patch-vscode-product.mjs');
    if (fs.existsSync(patch)) execSync(`node "${patch}"`, { stdio: 'inherit', cwd: ROOT });
    return;
  }
  const zipPath = path.join(VENDOR, 'vscode-win32-x64.zip');
  fs.mkdirSync(VENDOR, { recursive: true });
  const url = `https://update.code.visualstudio.com/${VSCODE_VERSION}/win32-x64-archive/stable`;
  await download(url, zipPath);
  if (fs.existsSync(dest)) fs.rmSync(dest, { recursive: true, force: true });
  extractZip(zipPath, dest);
  fs.unlinkSync(zipPath);
  if (!findCodeCmd(dest)) {
    throw new Error('VS Code extract failed — code.cmd not found');
  }
  console.log('[fetch-workbench] VS Code win32 ready at', dest);
  const patch = path.join(ROOT, 'scripts', 'patch-vscode-product.mjs');
  if (fs.existsSync(patch)) {
    execSync(`node "${patch}"`, { stdio: 'inherit', cwd: ROOT });
  }
}

async function fetchLinux() {
  const dest = path.join(VENDOR, 'openvscode-server');
  const marker = path.join(dest, `openvscode-server-${OVS_VERSION.replace('openvscode-server-', '')}`, 'bin', 'openvscode-server');
  const flatMarker = path.join(dest, 'bin', 'openvscode-server');
  if (fs.existsSync(marker) || fs.existsSync(flatMarker)) {
    console.log('[fetch-workbench] OpenVSCode Server already present');
    return;
  }
  const tarPath = path.join(VENDOR, 'openvscode-server.tar.gz');
  fs.mkdirSync(VENDOR, { recursive: true });
  const url = `https://github.com/gitpod-io/openvscode-server/releases/download/${OVS_VERSION}/${OVS_VERSION}-linux-x64.tar.gz`;
  await download(url, tarPath);
  extractTarGz(tarPath, dest);
  fs.unlinkSync(tarPath);
  console.log('[fetch-workbench] OpenVSCode Server ready at', dest);
}

async function main() {
  if (process.platform === 'win32') {
    await fetchWindows();
  } else {
    await fetchLinux();
  }
}

main().catch((e) => {
  console.error('[fetch-workbench]', e.message || e);
  process.exit(1);
});
