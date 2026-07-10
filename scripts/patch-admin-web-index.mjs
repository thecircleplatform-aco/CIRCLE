/**
 * Replace consumer Circle boot splash with Circle Admin splash + real % loader.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(__dirname, '..');
const clientPublic = path.join(repoRoot, 'client', 'public');

function readAppVersion() {
  try {
    const aj = JSON.parse(fs.readFileSync(path.join(repoRoot, 'client', 'app.json'), 'utf8'));
    return String(aj?.expo?.version || '2.0.0').trim() || '2.0.0';
  } catch {
    return '2.0.0';
  }
}

function stripConsumerBootSplash(html) {
  const marker = 'id="circle-web-boot-splash"';
  let idx = html.indexOf(marker);
  if (idx === -1) {
    return html.replace(/\s*<div class="circle-web-boot-footer">[\s\S]*?<\/div>\s*<\/div>\s*/g, '');
  }
  const start = html.lastIndexOf('<div', idx);
  let depth = 0;
  let i = start;
  while (i < html.length) {
    if (html.slice(i, i + 4) === '<div') depth++;
    if (html.slice(i, i + 6) === '</div>') {
      depth--;
      if (depth === 0) {
        i += 6;
        break;
      }
    }
    i++;
  }
  return html.slice(0, start) + html.slice(i);
}

function stripAdminBootSplash(html) {
  const marker = 'id="circle-admin-boot-splash"';
  const idx = html.indexOf(marker);
  if (idx === -1) return html;
  const start = html.lastIndexOf('<div', idx);
  let depth = 0;
  let i = start;
  while (i < html.length) {
    if (html.slice(i, i + 4) === '<div') depth++;
    if (html.slice(i, i + 6) === '</div>') {
      depth--;
      if (depth === 0) {
        i += 6;
        break;
      }
    }
    i++;
  }
  return html.slice(0, start) + html.slice(i);
}

export function patchAdminWebIndex(targetDir) {
  const indexPath = path.join(targetDir, 'index.html');
  if (!fs.existsSync(indexPath)) return;

  const appVersion = readAppVersion();
  const adminCss = path.join(clientPublic, 'admin-loading-shell.css');
  const adminJs = path.join(clientPublic, 'admin-boot-progress.js');
  const adminFragment = path.join(clientPublic, 'admin-boot-splash.fragment.html');

  for (const f of [adminCss, adminJs, adminFragment]) {
    fs.copyFileSync(f, path.join(targetDir, path.basename(f)));
  }

  let html = fs.readFileSync(indexPath, 'utf8');

  html = stripConsumerBootSplash(html);
  html = html.replace(
    /<!-- The root element for your Expo app\. -->\s*<\/div>/g,
    '<!-- The root element for your Expo app. -->'
  );
  html = html.replace(/<link rel="stylesheet" href="\/loading-shell\.css"[^>]*>\s*/g, '');

  if (!html.includes('admin-boot-progress.js')) {
    if (html.includes('<script src="/boot-theme.js"></script>')) {
      html = html.replace(
        '<script src="/boot-theme.js"></script>',
        '<script src="/boot-theme.js"></script>\n<script src="/admin-boot-progress.js"></script>\n<link rel="stylesheet" href="/admin-loading-shell.css" />'
      );
    } else {
      html = html.replace('</head>', '<script src="/admin-boot-progress.js"></script>\n<link rel="stylesheet" href="/admin-loading-shell.css" />\n</head>');
    }
  }

  if (!html.includes('circle-admin-boot-splash')) {
    const splash = fs
      .readFileSync(adminFragment, 'utf8')
      .replace('__VERSION__', `v${appVersion}`);
    if (html.includes('<div id="root"></div>')) {
      html = html.replace('<div id="root"></div>', `${splash}\n    <div id="root"></div>`);
    } else {
      html = html.replace(/<div id="root"[^>]*>\s*<\/div>/, (m) => `${splash}\n    ${m}`);
    }
  } else {
    html = stripAdminBootSplash(html);
    const splash = fs
      .readFileSync(adminFragment, 'utf8')
      .replace('__VERSION__', `v${appVersion}`);
    html = html.replace('<div id="root"></div>', `${splash}\n    <div id="root"></div>`);
  }

  html = html
    .replace(/<link rel="preconnect" href="https:\/\/fonts\.gstatic\.com"[^>]*>\s*/g, '')
    .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*"[^>]*>\s*/g, '');

  html = html.replace(/<link rel="manifest" href="\/manifest\.webmanifest"[^>]*>\s*/g, '');

  fs.writeFileSync(indexPath, html);

  const swPath = path.join(targetDir, 'sw.js');
  if (fs.existsSync(swPath)) {
    fs.unlinkSync(swPath);
  }
}
