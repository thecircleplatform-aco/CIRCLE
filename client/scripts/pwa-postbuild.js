const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const publicDir = path.join(projectRoot, 'public');

const requiredPublicFiles = [
  'manifest.webmanifest',
  'sw.js',
  'circle-icon.svg',
  'boot-theme.js',
  'loading-shell.css',
  'boot-splash.fragment.html',
];

function cacheNameForVersion(version) {
  const safe = String(version || '0')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-');
  return `circle-web-v${safe}`;
}

/** Production deploy: bust service-worker caches when app version changes. */
function patchServiceWorkerCacheName(filePath, cacheName) {
  let sw = fs.readFileSync(filePath, 'utf8');
  if (!/const CACHE_NAME = ['"][^'"]+['"];/.test(sw)) {
    throw new Error(`Could not patch CACHE_NAME in ${filePath}`);
  }
  sw = sw.replace(/const CACHE_NAME = ['"][^'"]+['"];/, `const CACHE_NAME = '${cacheName}';`);
  fs.writeFileSync(filePath, sw);
}

for (const fileName of requiredPublicFiles) {
  const src = path.join(publicDir, fileName);
  const dest = path.join(distDir, fileName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required PWA asset: ${src}`);
  }
  fs.copyFileSync(src, dest);
}

const indexPath = path.join(distDir, 'index.html');
if (!fs.existsSync(indexPath)) {
  throw new Error(`Missing web output file: ${indexPath}`);
}

const appJsonPath = path.join(projectRoot, 'app.json');
let appVersion = '2.0.0';
try {
  const aj = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  appVersion = String(aj?.expo?.version || appVersion).trim() || appVersion;
} catch (_) {
  /* keep default */
}

const swCacheName = cacheNameForVersion(appVersion);
const distSwPath = path.join(distDir, 'sw.js');
patchServiceWorkerCacheName(distSwPath, swCacheName);
console.log(`[pwa] service worker cache: ${swCacheName}`);

const SPLASH_MARKER = 'id="circle-web-boot-splash"';

const MOBILE_COMPOSITOR_CSS = `<style id="circle-mobile-compositor-safe">
@media (hover: none) and (pointer: coarse) {
  [data-mobile-safe-shell="true"] {
    isolation: isolate;
    overflow-x: hidden !important;
    max-width: 100vw;
  }
  [data-scroll-rail="true"] img {
    -webkit-transform: none !important;
    transform: none !important;
  }
}
</style>`;

const WEB_TEXT_INPUT_CSS = `<style id="circle-web-text-input-safe">
#root input,
#root textarea {
  background-color: transparent !important;
  border: none !important;
  outline: none !important;
  outline-style: none !important;
  outline-width: 0 !important;
  box-shadow: none !important;
  -webkit-appearance: none;
  appearance: none;
}
#root input:focus,
#root textarea:focus {
  outline: none !important;
  box-shadow: none !important;
}
#root input:-webkit-autofill,
#root input:-webkit-autofill:hover,
#root input:-webkit-autofill:focus,
#root textarea:-webkit-autofill {
  -webkit-text-fill-color: inherit !important;
  caret-color: inherit;
  transition: background-color 99999s ease-out 0s;
  box-shadow: 0 0 0 1000px transparent inset !important;
}
</style>`;

const NOTO_EMOJI_FONT_LINK = `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=swap">`;

const bootSplashHeadInjection = [
  '<meta name="theme-color" content="#ffffff" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
  '<script src="/boot-theme.js"></script>',
  '<link rel="stylesheet" href="/loading-shell.css" />',
  '<style>html, body { overscroll-behavior: none; }</style>',
  NOTO_EMOJI_FONT_LINK,
  MOBILE_COMPOSITOR_CSS,
  WEB_TEXT_INPUT_CSS,
].join('\n');

const fragmentPath = path.join(publicDir, 'boot-splash.fragment.html');
const bootSplashBodyInjection = fs
  .readFileSync(fragmentPath, 'utf8')
  .replace('__VERSION__', `v${appVersion}`);

const injection = '<link rel="manifest" href="/manifest.webmanifest">';

let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('manifest.webmanifest')) {
  html = html.replace('</head>', `${injection}\n${bootSplashHeadInjection}\n</head>`);
} else if (!html.includes('loading-shell.css')) {
  html = html.replace('</head>', `${bootSplashHeadInjection}\n</head>`);
} else if (!html.includes('circle-mobile-compositor-safe')) {
  html = html.replace('</head>', `${MOBILE_COMPOSITOR_CSS}\n</head>`);
} else if (!html.includes('circle-web-text-input-safe')) {
  html = html.replace('</head>', `${WEB_TEXT_INPUT_CSS}\n</head>`);
}

if (!html.includes('family=Noto+Color+Emoji')) {
  html = html.replace('</head>', `${NOTO_EMOJI_FONT_LINK}\n</head>`);
}

if (!html.includes(SPLASH_MARKER)) {
  const cleanRoot = '<div id="root"></div>';
  if (html.includes(cleanRoot)) {
    html = html.replace(cleanRoot, `${bootSplashBodyInjection}\n    ${cleanRoot}`);
  } else {
    html = html.replace(/<div id="root"[^>]*>\s*<\/div>/, (m) => `${bootSplashBodyInjection}\n    ${m}`);
  }
}

fs.writeFileSync(indexPath, html);
console.log('PWA postbuild complete');
