const { app, BrowserWindow, shell, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const url = require('url');

/** Virtual host label for bundled Expo web (parity with native desktop). */
const BUNDLED_HOST = 'circle.local';

let bundledStaticServer = null;

function resolveAppIconImage() {
  const candidates = [
    path.join(__dirname, 'icon.ico'),
    path.join(__dirname, 'icon.png'),
    path.join(__dirname, '..', 'assets', 'icon.png'),
  ];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    const img = nativeImage.createFromPath(p);
    if (!img.isEmpty()) return img;
  }
  return undefined;
}

/** Production web app (updates when you run deploy:fly:web). */
const DEFAULT_PROD_URL = 'https://white-surf-6007.fly.dev';
/** Local Expo web (`npm run web` in client/). */
const DEFAULT_DEV_URL = 'http://localhost:8005';

function resolveBundledWebRoot() {
  const candidates = [
    path.join(__dirname, '..', 'desktop-native', 'resources', 'web'),
    path.join(__dirname, '..', 'dist'),
  ];
  for (const root of candidates) {
    if (fs.existsSync(path.join(root, 'index.html'))) return root;
  }
  return null;
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.wasm': 'application/wasm',
    '.map': 'application/json',
  };
  return map[ext] || 'application/octet-stream';
}

function startBundledStaticServer(webRoot) {
  if (bundledStaticServer) return Promise.resolve(bundledStaticServer.port);

  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const parsed = url.parse(req.url || '/');
        let rel = decodeURIComponent(parsed.pathname || '/');
        if (rel === '/') rel = '/index.html';
        const safe = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
        const filePath = path.join(webRoot, safe);
        if (!filePath.startsWith(webRoot)) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          const fallback = path.join(webRoot, 'index.html');
          if (fs.existsSync(fallback)) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(fallback).pipe(res);
            return;
          }
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': contentTypeFor(filePath) });
        fs.createReadStream(filePath).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(String(err));
      }
    });
    server.listen(0, '127.0.0.1', () => {
      bundledStaticServer = server;
      resolve(server.address().port);
    });
    server.on('error', reject);
  });
}

function isBundledMode() {
  const v = process.env.CIRCLE_DESKTOP_BUNDLED;
  return v === '1' || v === 'true' || v === 'TRUE';
}

function startUrl() {
  if (process.env.CIRCLE_DESKTOP_URL?.trim()) {
    return process.env.CIRCLE_DESKTOP_URL.trim().replace(/\/$/, '');
  }
  if (process.env.CIRCLE_DESKTOP_DEV === '1') {
    return (process.env.CIRCLE_DESKTOP_DEV_URL || DEFAULT_DEV_URL).trim();
  }
  if (isBundledMode()) {
    const root = resolveBundledWebRoot();
    if (root) return `__bundled__:${root}`;
  }
  return DEFAULT_PROD_URL;
}

function createWindow() {
  const icon = resolveAppIconImage();
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Circle',
    icon,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  const resolved = startUrl();
  const load = async () => {
    let target = resolved;
    if (resolved.startsWith('__bundled__:')) {
      const webRoot = resolved.slice('__bundled__:'.length);
      const port = await startBundledStaticServer(webRoot);
      target = `http://127.0.0.1:${port}/index.html`;
      console.log('[circle-desktop] bundled mode:', webRoot);
    }
    win.loadURL(target).catch((err) => {
      console.error('[circle-desktop] loadURL failed:', target, err);
    });
  };
  load().catch((err) => console.error('[circle-desktop] load failed:', err));

  win.webContents.setWindowOpenHandler(({ url: target }) => {
    if (target.startsWith('http://') || target.startsWith('https://')) {
      shell.openExternal(target);
    }
    return { action: 'deny' };
  });

  return win;
}

app.whenReady().then(() => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.anonymous.circle.desktop');
  }
  Menu.setApplicationMenu(null);
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (bundledStaticServer) {
    bundledStaticServer.close();
    bundledStaticServer = null;
  }
  if (process.platform !== 'darwin') app.quit();
});
