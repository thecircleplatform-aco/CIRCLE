/**
 * Build Circle Studio DevKit bundle from client UI surface (themes, strings, layouts, assets).
 * Output: Studio/devkit/bundle/ + Studio/devkit/manifest.json
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const BUNDLE_ROOT = path.join(REPO_ROOT, 'Studio', 'devkit', 'bundle');
const MANIFEST_PATH = path.join(REPO_ROOT, 'Studio', 'devkit', 'manifest.json');

const VERSION = process.env.STUDIO_DEVKIT_VERSION || '0.2.0';
const CHANGELOG =
  process.env.STUDIO_DEVKIT_CHANGELOG ||
  'Theme tokens from shellTheme, nav strings, screen layouts, brand assets.';

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function writeBundleFile(relPath, content) {
  const full = path.join(BUNDLE_ROOT, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
  fs.writeFileSync(full, text, 'utf8');
  return { path: relPath.replace(/\\/g, '/'), content: text, hash: sha256(text) };
}

function extractStringsFromTs() {
  const src = fs.readFileSync(path.join(REPO_ROOT, 'client', 'lib', 'appUiStrings.ts'), 'utf8');
  const enMatch = src.match(/const EN:\s*Record<string,\s*string>\s*=\s*\{([\s\S]*?)\n\};/);
  if (!enMatch) return {};
  const block = enMatch[1];
  const out = {};
  const re = /'([^']+)':\s*'((?:\\'|[^'])*)'|"([^"]+)":\s*"((?:\\"|[^"])*)"/g;
  let m;
  while ((m = re.exec(block))) {
    const key = m[1] || m[3];
    const val = (m[2] || m[4] || '').replace(/\\'/g, "'");
    if (
      key.startsWith('nav.') ||
      key.startsWith('auth.') ||
      key.startsWith('studio.') ||
      key.startsWith('common.') ||
      key.startsWith('drops.') ||
      key.startsWith('explore.') ||
      key.startsWith('chats.')
    ) {
      out[key] = val;
    }
  }
  out['studio.welcome'] = out['studio.welcome'] || 'Welcome to Circle Studio';
  out['studio.cta'] = out['studio.cta'] || 'Edit theme, strings, and layouts — preview updates live.';
  return out;
}

function buildThemeTokens() {
  return {
    version: VERSION,
    mode: 'dark',
    brand: '#229ED9',
    bg: '#05070a',
    surface: '#131316',
    surface2: '#1c1c20',
    elevated: '#0e0e10',
    text: '#f8fafc',
    textSecondary: '#c8cad0',
    textMuted: '#94969e',
    accent: '#229ED9',
    accentSoft: 'rgba(34, 158, 217, 0.22)',
    border: 'rgba(255, 255, 255, 0.12)',
    navBg: 'rgba(8, 8, 10, 0.94)',
    navBorder: 'rgba(255, 255, 255, 0.14)',
    securityPositive: '#34d399',
    errorText: '#fecaca',
    chatIncomingBg: '#1a2332',
    chatOutgoingBg: '#2a6289',
  };
}

function buildScreenLayouts() {
  const tabs = ['drops', 'explore', 'chats', 'mart', 'rooms', 'you'];
  const screens = {};
  for (const tab of tabs) {
    screens[`ui/screens/${tab}.layout.json`] = {
      screen: tab,
      version: VERSION,
      navKey: `nav.${tab === 'explore' ? 'explore' : tab}`,
      sections: [
        { type: 'header', titleKey: `nav.${tab === 'explore' ? 'explore' : tab}` },
        { type: 'content', component: `${tab}Feed` },
      ],
    };
  }
  screens['ui/screens/auth.layout.json'] = {
    screen: 'auth',
    version: VERSION,
    sections: [
      { type: 'hero', titleKey: 'auth.signIn.title', subtitleKey: 'auth.signIn.sub' },
      { type: 'form', fields: ['emailOrCircleId', 'password'] },
    ],
  };
  return screens;
}

function copyBrandAssets() {
  const brandDir = path.join(REPO_ROOT, 'brand');
  const copied = [];
  for (const name of ['logo.svg', 'circle-icon.svg', 'circle-logo.svg']) {
    const src = path.join(brandDir, name);
    if (!fs.existsSync(src)) continue;
    const rel = `assets/brand/${name}`;
    const content = fs.readFileSync(src, 'utf8');
    copied.push(writeBundleFile(rel, content));
  }
  return copied;
}

function walkHashes(dir, base = '') {
  const entries = [];
  if (!fs.existsSync(dir)) return entries;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = base ? `${base}/${name}` : name;
    if (fs.statSync(full).isDirectory()) {
      entries.push(...walkHashes(full, rel));
    } else {
      const content = fs.readFileSync(full, 'utf8');
      entries.push({ path: rel.replace(/\\/g, '/'), hash: sha256(content) });
    }
  }
  return entries;
}

function main() {
  if (fs.existsSync(BUNDLE_ROOT)) {
    fs.rmSync(BUNDLE_ROOT, { recursive: true, force: true });
  }
  fs.mkdirSync(BUNDLE_ROOT, { recursive: true });

  const files = [];
  files.push(writeBundleFile('ui/theme.tokens.json', buildThemeTokens()));
  files.push(writeBundleFile('ui/strings.en.json', extractStringsFromTs()));

  const zhSrc = path.join(REPO_ROOT, 'client', 'lib', 'appUiStrings.ts');
  const zhMatch = fs.readFileSync(zhSrc, 'utf8').match(/const ZH:\s*Record<string,\s*string>\s*=\s*\{([\s\S]*?)\n\};/);
  if (zhMatch) {
    const zh = {};
    const re = /'([^']+)':\s*'((?:\\'|[^'])*)'/g;
    let m;
    while ((m = re.exec(zhMatch[1]))) {
      if (m[1].startsWith('nav.')) zh[m[1]] = m[2];
    }
    if (Object.keys(zh).length) files.push(writeBundleFile('ui/strings.zh.json', zh));
  }

  for (const [rel, layout] of Object.entries(buildScreenLayouts())) {
    files.push(writeBundleFile(rel, layout));
  }

  files.push(
    writeBundleFile('hooks/example.circlehook.json', {
      id: 'example-greeting',
      version: VERSION,
      description: 'Declarative hook — compiled on approve (Phase 2).',
      trigger: 'on_drop_post',
      rules: [{ field: 'title', op: 'minLength', value: 3 }],
    })
  );

  files.push(...copyBrandAssets());

  const fileHashes = walkHashes(BUNDLE_ROOT);
  const manifest = {
    version: VERSION,
    builtAt: Date.now(),
    changelog: CHANGELOG,
    fileCount: fileHashes.length,
    fileHashes: Object.fromEntries(fileHashes.map((f) => [f.path, f.hash])),
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`[studio-devkit] v${VERSION} — ${fileHashes.length} files → ${BUNDLE_ROOT}`);
}

main();
