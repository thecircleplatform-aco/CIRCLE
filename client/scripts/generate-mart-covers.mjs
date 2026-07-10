/**
 * Generates 4:3 Mart mini-circle cover PNGs into client/assets/mart/.
 * Run: node client/scripts/generate-mart-covers.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'assets', 'mart');
const W = 960;
const H = 720;

/** @type {Array<{ file: string; key: string; from: string; to: string; iconSvg: string }>} */
const COVERS = [
  {
    file: 'save-messages-cover.png',
    key: 'mart:save-messages-cover',
    from: '#0c4a6e',
    to: '#229ED9',
    iconSvg: bookmarkIcon('#f8fafc'),
  },
  {
    file: 'pinned-messages-cover.png',
    key: 'mart:pinned-messages-cover',
    from: '#78350f',
    to: '#f59e0b',
    iconSvg: pinIcon('#fff7ed'),
  },
  {
    file: 'rivenn-ai-cover.png',
    key: 'mart:rivenn-ai-cover',
    from: '#164e63',
    to: '#22d3ee',
    iconSvg: sparklesIcon('#ecfeff'),
  },
  {
    file: 'ghost-security-cover.png',
    key: 'mart:ghost-security-cover',
    from: '#064e3b',
    to: '#34d399',
    iconSvg: ghostIcon('#ecfdf5'),
  },
  {
    file: 'ai-support-cover.png',
    key: 'mart:ai-support-cover',
    from: '#1e3a8a',
    to: '#60a5fa',
    iconSvg: lifebuoyIcon('#eff6ff'),
  },
  {
    file: 'translator-cover.png',
    key: 'mart:translator-cover',
    from: '#4c1d95',
    to: '#a78bfa',
    iconSvg: languagesIcon('#f5f3ff'),
  },
  {
    file: 'web-console-cover.png',
    key: 'mart:web-console-cover',
    from: '#0c4a6e',
    to: '#38bdf8',
    iconSvg: globeShieldIcon('#f0f9ff'),
  },
  {
    file: 'family-cover.png',
    key: 'mart:family-cover',
    from: '#831843',
    to: '#f472b6',
    iconSvg: usersIcon('#fdf2f8'),
  },
  {
    file: 'class-study-cover.png',
    key: 'mart:class-study-cover',
    from: '#312e81',
    to: '#818cf8',
    iconSvg: graduationIcon('#eef2ff'),
  },
  {
    file: 'circle-notes-cover.png',
    key: 'mart:circle-notes-cover',
    from: '#134e4a',
    to: '#2dd4bf',
    iconSvg: stickyNoteIcon('#f0fdfa'),
  },
  {
    file: 'smart-reminders-cover.png',
    key: 'mart:smart-reminders-cover',
    from: '#7c2d12',
    to: '#fb923c',
    iconSvg: calendarIcon('#fff7ed'),
  },
];

function bookmarkIcon(stroke) {
  return iconWrap(`
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
  `);
}

function pinIcon(stroke) {
  return iconWrap(`
    <path d="M12 17v5" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M9 3h6l1 7h4l-7 8v-6H9l-1-9z" fill="${stroke}" opacity="0.92"/>
  `);
}

function sparklesIcon(stroke) {
  return iconWrap(`
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="4" fill="${stroke}" opacity="0.35"/>
  `);
}

function ghostIcon(stroke) {
  return iconWrap(`
    <path d="M9 10h.01M15 10h.01" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M12 2c-4 0-7 3-7 7v9l3-2 2 2 2-2 2 2 3-2V9c0-4-3-7-7-7z" fill="${stroke}" opacity="0.88"/>
  `);
}

function lifebuoyIcon(stroke) {
  return iconWrap(`
    <circle cx="12" cy="12" r="9" fill="none" stroke="${stroke}" stroke-width="2.2"/>
    <circle cx="12" cy="12" r="4" fill="none" stroke="${stroke}" stroke-width="2.2"/>
    <path d="M7.5 7.5l3 3M13.5 13.5l3 3M16.5 7.5l-3 3M10.5 13.5l-3 3" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
  `);
}

function languagesIcon(stroke) {
  return iconWrap(`
    <path d="M5 8h8M5 12h6" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M13 4h6v16h-6" fill="none" stroke="${stroke}" stroke-width="2.2"/>
    <path d="M16 8h3M16 12h3" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
  `);
}

function globeShieldIcon(stroke) {
  return iconWrap(`
    <circle cx="12" cy="12" r="9" fill="none" stroke="${stroke}" stroke-width="2"/>
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" stroke="${stroke}" stroke-width="1.6" opacity="0.7"/>
    <path d="M12 7l4 2v3c0 2.5-1.8 4.5-4 5-2.2-.5-4-2.5-4-5V9l4-2z" fill="${stroke}" opacity="0.45"/>
  `);
}

function usersIcon(stroke) {
  return iconWrap(`
    <circle cx="9" cy="8" r="3" fill="${stroke}" opacity="0.85"/>
    <circle cx="16" cy="9" r="2.5" fill="${stroke}" opacity="0.55"/>
    <path d="M4 19c0-3 2.2-5 5-5s5 2 5 5" fill="${stroke}" opacity="0.75"/>
    <path d="M14 19c0-2 1.4-3.5 3-4" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
  `);
}

function graduationIcon(stroke) {
  return iconWrap(`
    <path d="M2 9l10-5 10 5-10 5-10-5z" fill="${stroke}" opacity="0.9"/>
    <path d="M6 12v4c0 2 3 4 6 4s6-2 6-4v-4" fill="none" stroke="${stroke}" stroke-width="2"/>
    <path d="M20 10v6" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
  `);
}

function stickyNoteIcon(stroke) {
  return iconWrap(`
    <rect x="5" y="4" width="14" height="16" rx="2" fill="${stroke}" opacity="0.85"/>
    <path d="M8 9h8M8 13h6" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round" opacity="0.35"/>
  `);
}

function calendarIcon(stroke) {
  return iconWrap(`
    <rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="${stroke}" stroke-width="2.2"/>
    <path d="M8 3v4M16 3v4M4 10h16" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="9" cy="14" r="1.4" fill="${stroke}"/>
    <circle cx="15" cy="14" r="1.4" fill="${stroke}"/>
  `);
}

function iconWrap(paths) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="220" height="220">${paths}</svg>`;
}

function gradientSvg(from, to) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <defs>
        <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${from}"/>
          <stop offset="100%" stop-color="${to}"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="38%" r="55%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <rect width="100%" height="100%" fill="url(#glow)"/>
      <ellipse cx="820" cy="120" rx="180" ry="90" fill="#ffffff" opacity="0.06"/>
      <ellipse cx="120" cy="620" rx="200" ry="100" fill="#000000" opacity="0.12"/>
    </svg>`,
    'utf8'
  );
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  for (const cover of COVERS) {
    const outPath = path.join(outDir, cover.file);
    const bg = await sharp(gradientSvg(cover.from, cover.to)).png().toBuffer();
    const icon = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
        <g transform="translate(${W / 2 - 110}, ${H / 2 - 130})">
          <circle cx="110" cy="110" r="108" fill="#0f172a" opacity="0.18"/>
          <circle cx="110" cy="110" r="92" fill="#ffffff" opacity="0.08"/>
          ${cover.iconSvg.replace(/<svg[^>]*>|<\/svg>/g, '')}
        </g>
        <text x="48" y="64" fill="rgba(255,255,255,0.55)" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="700" letter-spacing="3">CIRCLE OFFICIAL</text>
      </svg>`,
      'utf8'
    );
    await sharp(bg)
      .composite([{ input: await sharp(icon).png().toBuffer(), top: 0, left: 0 }])
      .png({ compressionLevel: 9 })
      .toFile(outPath);
    console.log(`  ${cover.file}  (${cover.key})`);
  }
  console.log(`\nGenerated ${COVERS.length} covers → ${outDir}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
