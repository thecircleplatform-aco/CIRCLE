/**
 * Multi-size icon.ico from client/assets/icon.png (Windows taskbar + Circle.exe).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import pngToIco from 'png-to-ico';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.join(__dirname, '..');
const srcPng = path.join(desktopRoot, '..', 'assets', 'icon.png');
const outIco = path.join(desktopRoot, 'icon.ico');
const outPng = path.join(desktopRoot, 'icon.png');
const tmpDir = path.join(desktopRoot, '.icon-tmp');

const SIZES = [16, 24, 32, 48, 64, 128, 256];

if (!fs.existsSync(srcPng)) {
  console.error('[prepare-icon] Missing', srcPng);
  process.exit(1);
}

let sharp;
try {
  sharp = require(path.join(desktopRoot, '..', 'node_modules', 'sharp'));
} catch {
  console.warn('[prepare-icon] sharp not found — single-size ico');
}

fs.copyFileSync(srcPng, outPng);
fs.mkdirSync(tmpDir, { recursive: true });

let pngPaths;
if (sharp) {
  pngPaths = [];
  for (const size of SIZES) {
    const out = path.join(tmpDir, `icon-${size}.png`);
    await sharp(srcPng).resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(out);
    pngPaths.push(out);
  }
} else {
  pngPaths = [srcPng];
}

const ico = await pngToIco(pngPaths);
fs.writeFileSync(outIco, ico);
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('[prepare-icon] wrote', outIco);
