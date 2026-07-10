/**
 * Bakes Circle Studio extension into VS Code built-in extensions folder.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'Studio', 'extension');
const BUILD_SCRIPT = path.join(ROOT, 'scripts', 'build-studio-extension.mjs');
const VSCODE_EXT = path.join(ROOT, 'Studio', 'vendor', 'vscode', 'resources', 'app', 'extensions', 'circle-studio');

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
    console.error('[bake-builtin] missing Studio/extension/package.json');
    process.exit(1);
  }

  if (fs.existsSync(BUILD_SCRIPT)) {
    execSync(`node "${BUILD_SCRIPT}"`, { stdio: 'inherit', cwd: ROOT });
  }

  const vendorExt = path.join(ROOT, 'Studio', 'vendor', 'extensions', 'circle-studio');
  const from = fs.existsSync(path.join(vendorExt, 'package.json')) ? vendorExt : SRC;

  if (!fs.existsSync(path.join(ROOT, 'Studio', 'vendor', 'vscode', 'resources', 'app', 'extensions'))) {
    console.warn('[bake-builtin] VS Code not fetched — skipping built-in bake');
    return;
  }

  if (fs.existsSync(VSCODE_EXT)) fs.rmSync(VSCODE_EXT, { recursive: true, force: true });
  copyRecursive(from, VSCODE_EXT);

  const pkgPath = path.join(VSCODE_EXT, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.isBuiltin = true;
  pkg.publisher = 'circle';
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

  console.log('[bake-builtin] circle-studio →', VSCODE_EXT);
}

main();
