/**
 * Generates PNGs for Expo icon, Android adaptive foreground, and splash from `brand/circle-icon.svg`.
 * Run: `npm run brand:sync` then `npm --prefix client run assets:brand` (requires `sharp`).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.join(__dirname, '..');
const repoRoot = path.join(clientRoot, '..');
const svgPath = path.join(repoRoot, 'brand', 'circle-icon.svg');
const iconBg = { r: 15, g: 23, b: 42, alpha: 1 };
const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
const RING_LIGHT = '#229ED9';
const RING_DARK = '#f8fafc';
const SPLASH_W = 1080;
const SPLASH_H = 1920;

function svgWithStroke(svgBuffer, stroke) {
  return Buffer.from(svgBuffer.toString('utf8').replace(/#229ed9/gi, stroke), 'utf8');
}

/** Full-bleed boot canvas — ring centered, no contrasting box on white/black. */
async function writeFullBleedSplash(svg, stroke, bg, outPath) {
  const tinted = svgWithStroke(svg, stroke);
  const logoSize = 300;
  const logoBuf = await sharp(tinted)
    .resize(logoSize, logoSize, { fit: 'contain', background: transparent })
    .png()
    .toBuffer();
  const top = Math.round(SPLASH_H * 0.36 - logoSize / 2);
  const left = Math.round(SPLASH_W / 2 - logoSize / 2);
  await sharp({
    create: { width: SPLASH_W, height: SPLASH_H, channels: 4, background: bg },
  })
    .composite([{ input: logoBuf, top, left }])
    .png()
    .toFile(outPath);
}

async function main() {
  const svg = fs.readFileSync(svgPath);
  const assets = path.join(clientRoot, 'assets');

  await sharp(svg)
    .resize(1024, 1024, { fit: 'contain', background: iconBg })
    .png()
    .toFile(path.join(assets, 'icon.png'));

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

  await writeFullBleedSplash(
    svg,
    RING_LIGHT,
    { r: 255, g: 255, b: 255, alpha: 1 },
    path.join(assets, 'splash-screen.png')
  );
  await writeFullBleedSplash(
    svg,
    RING_DARK,
    { r: 0, g: 0, b: 0, alpha: 1 },
    path.join(assets, 'splash-screen-dark.png')
  );

  console.log(
    'Wrote assets/icon.png, assets/adaptive-icon.png, assets/splash-screen.png, assets/splash-screen-dark.png'
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
