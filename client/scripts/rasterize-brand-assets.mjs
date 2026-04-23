/**
 * Generates PNGs for Expo icon, Android adaptive foreground, and splash from `public/circle-icon.svg`.
 * Run from repo: `npm --prefix client run assets:brand` (requires `sharp`).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.join(__dirname, '..');
const svgPath = path.join(clientRoot, 'public', 'circle-icon.svg');
const bg = { r: 15, g: 23, b: 42, alpha: 1 };

async function main() {
  const svg = fs.readFileSync(svgPath);
  const assets = path.join(clientRoot, 'assets');

  await sharp(svg)
    .resize(1024, 1024, { fit: 'contain', background: bg })
    .png()
    .toFile(path.join(assets, 'icon.png'));

  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: transparent },
  })
    .composite([
      {
        input: await sharp(svg).resize(660, 660, { fit: 'contain', background: transparent }).png().toBuffer(),
        gravity: 'center',
      },
    ])
    .png()
    .toFile(path.join(assets, 'adaptive-icon.png'));

  const W = 1290;
  const H = 2796;
  const base = sharp({
    create: { width: W, height: H, channels: 4, background: bg },
  });
  const logoBuf = await sharp(svg).resize(780, 780, { fit: 'contain', background: bg }).png().toBuffer();
  await base
    .composite([{ input: logoBuf, gravity: 'center' }])
    .png()
    .toFile(path.join(assets, 'splash-screen.png'));

  console.log('Wrote assets/icon.png, assets/adaptive-icon.png, assets/splash-screen.png');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
