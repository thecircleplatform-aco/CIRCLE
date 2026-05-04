const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const publicDir = path.join(projectRoot, 'public');

const requiredPublicFiles = ['manifest.webmanifest', 'sw.js', 'circle-icon.svg'];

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

/** Mirrors `AppBootOverlay` / app.json web colors so the first paint matches native splash. */
const appJsonPath = path.join(projectRoot, 'app.json');
let appVersion = '1.0.0';
try {
  const aj = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  appVersion = String(aj?.expo?.version || appVersion).trim() || appVersion;
} catch (_) {
  /* keep default */
}

const SPLASH_MARKER = 'id="circle-web-boot-splash"';

const bootSplashHeadInjection = `
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#229ED9" />
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#229ED9" />
<style id="circle-web-boot-styles">
  html {
    background-color: #ffffff;
  }
  @media (prefers-color-scheme: dark) {
    html {
      background-color: #000000;
    }
  }
  #circle-web-boot-splash {
    position: fixed;
    inset: 0;
    z-index: 2147483646;
    display: flex;
    flex-direction: column;
    background-color: #ffffff;
    transition: opacity 0.28s ease-out;
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  }
  @media (prefers-color-scheme: dark) {
    #circle-web-boot-splash {
      background-color: #000000;
    }
  }
  #circle-web-boot-splash .circle-web-boot-main {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 0;
  }
  #circle-web-boot-splash .circle-web-boot-logo {
    width: 112px;
    height: 112px;
  }
  @media (prefers-color-scheme: dark) {
    #circle-web-boot-splash .circle-web-boot-logo {
      filter: brightness(0) invert(1);
    }
  }
  #circle-web-boot-splash .circle-web-boot-name {
    margin-top: 14px;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.5px;
    color: #0f172a;
  }
  @media (prefers-color-scheme: dark) {
    #circle-web-boot-splash .circle-web-boot-name {
      color: #ffffff;
    }
  }
  #circle-web-boot-splash .circle-web-boot-spinner-wrap {
    margin-top: 28px;
    height: 28px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  @keyframes circle-web-boot-spin {
    to {
      transform: rotate(360deg);
    }
  }
  #circle-web-boot-splash .circle-web-boot-spinner {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    animation: circle-web-boot-spin 0.72s linear infinite;
    border: 2px solid rgba(34, 158, 217, 0.28);
    border-top-color: #229ed9;
  }
  @media (prefers-color-scheme: dark) {
    #circle-web-boot-splash .circle-web-boot-spinner {
      border-color: rgba(255, 255, 255, 0.28);
      border-top-color: #ffffff;
    }
  }
  #circle-web-boot-splash .circle-web-boot-footer {
    flex-shrink: 0;
    padding-left: 24px;
    padding-right: 24px;
    padding-top: 8px;
    padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
    text-align: center;
  }
  #circle-web-boot-splash .circle-web-boot-footer-ver {
    font-size: 13px;
    font-weight: 600;
    color: #64748b;
  }
  #circle-web-boot-splash .circle-web-boot-powered {
    margin-top: 6px;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.04em;
    color: #64748b;
  }
  @media (prefers-color-scheme: dark) {
    #circle-web-boot-splash .circle-web-boot-footer-ver,
    #circle-web-boot-splash .circle-web-boot-powered {
      color: #94a3b8;
    }
  }
</style>
`.trim();

const bootSplashBodyInjection = `
<div id="circle-web-boot-splash" aria-hidden="true">
  <div class="circle-web-boot-main">
    <img class="circle-web-boot-logo" src="/circle-icon.svg" alt="" width="112" height="112" decoding="async" fetchpriority="high" />
    <div class="circle-web-boot-name">Circle</div>
    <div class="circle-web-boot-spinner-wrap"><div class="circle-web-boot-spinner" role="presentation"></div></div>
  </div>
  <div class="circle-web-boot-footer">
    <div class="circle-web-boot-footer-ver">v${appVersion}</div>
    <div class="circle-web-boot-powered">Powered by ACO</div>
  </div>
</div>
`.trim();

const injection = '<link rel="manifest" href="/manifest.webmanifest">';

let html = fs.readFileSync(indexPath, 'utf8');
if (!html.includes('manifest.webmanifest')) {
  html = html.replace('</head>', `${injection}</head>`);
}
if (!html.includes(SPLASH_MARKER)) {
  html = html.replace('</head>', `${bootSplashHeadInjection}</head>`);
  const rootMarker = '<div id="root"></div>';
  if (html.includes(rootMarker)) {
    html = html.replace(rootMarker, `${bootSplashBodyInjection}\n    ${rootMarker}`);
  } else {
    html = html.replace(/<div id="root"[^>]*>\s*<\/div>/, (m) => `${bootSplashBodyInjection}\n    ${m}`);
  }
}
fs.writeFileSync(indexPath, html);

console.log('PWA postbuild complete');
