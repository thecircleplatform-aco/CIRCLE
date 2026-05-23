const { app, BrowserWindow, shell, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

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

function startUrl() {
  if (process.env.CIRCLE_DESKTOP_URL?.trim()) {
    return process.env.CIRCLE_DESKTOP_URL.trim().replace(/\/$/, '');
  }
  if (process.env.CIRCLE_DESKTOP_DEV === '1') {
    return (process.env.CIRCLE_DESKTOP_DEV_URL || DEFAULT_DEV_URL).trim();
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

  const url = startUrl();
  win.loadURL(url).catch((err) => {
    console.error('[circle-desktop] loadURL failed:', url, err);
  });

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
  if (process.platform !== 'darwin') app.quit();
});
