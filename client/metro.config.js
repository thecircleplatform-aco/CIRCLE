const { getDefaultConfig } = require('expo/metro-config');
const os = require('os');
const path = require('path');

const config = getDefaultConfig(__dirname);

function shellDirPattern(dirName) {
  const root = __dirname.replace(/\\/g, '/');
  const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`${escaped}[/\\\\]${dirName}([/\\\\]|$)`);
}

function rootSubdirPattern(subPath) {
  const root = __dirname.replace(/\\/g, '/');
  const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sub = subPath.replace(/\//g, '[/\\\\]');
  return new RegExp(`${escaped}[/\\\\]${sub}([/\\\\]|$)`);
}

// Faster dev resolution on large monorepos / Windows paths.
config.resolver.unstable_enablePackageExports = true;
// Bump when Metro serves stale transforms (e.g. after syntax fixes on Windows).
config.cacheVersion = 'circle-v73-overlay-delim-emoji-glyph';

// Exclude top-level native shell trees only (not components/desktop/ shared UI).
config.resolver.blockList = [
  shellDirPattern('admin-native'),
  shellDirPattern('admin-secure-native'),
  shellDirPattern('desktop-native'),
  shellDirPattern('desktop'),
  shellDirPattern('android'),
  shellDirPattern('ios'),
  rootSubdirPattern('.git'),
  /\.tmp-check\.js$/,
];
// More parallel transforms on dev machines (big Android graphs were stalling ~50–60%).
const cpuCount = os.cpus()?.length ?? 4;
config.maxWorkers = Math.max(2, Math.min(6, cpuCount - 1));

if (process.platform === 'win32') {
  // Watchman is often missing/broken on Windows → "Failed to start watch mode" + stale bundles.
  process.env.CHOKIDAR_USEPOLLING = process.env.CHOKIDAR_USEPOLLING || '1';
  process.env.CHOKIDAR_INTERVAL = process.env.CHOKIDAR_INTERVAL || '1000';
  config.watcher = {
    ...config.watcher,
    healthCheck: { enabled: false },
    useWatchman: false,
    unstable_lazySha1: true,
    unstable_autoSaveCache: { enabled: true, debounceMs: 5000 },
  };
  // Monorepo root is repo/ — keep Metro scoped to client/ only (smaller watch graph).
  config.watchFolders = [__dirname];
  // Smaller worker pool on Windows — large graphs + polling can miss the 4 min watch deadline.
  config.maxWorkers = Math.max(2, Math.min(4, cpuCount - 1));
}

const workletsWebMock = path.resolve(__dirname, 'mocks', 'react-native-worklets.js');
const realtimekitUiCjs = path.resolve(
  __dirname,
  'node_modules/@cloudflare/realtimekit-ui/dist/index.cjs.js'
);
const realtimekitReactUiCjs = path.resolve(
  __dirname,
  'node_modules/@cloudflare/realtimekit-react-ui/dist/index.js'
);

config.resolver = {
  ...config.resolver,
  resolveRequest: (context, moduleName, platform) => {
    if (platform === 'web') {
      // Redirect react-native-worklets to a web-safe no-op stub on web
      if (moduleName === 'react-native-worklets') {
        return { type: 'sourceFile', filePath: workletsWebMock };
      }
      // Expo export uses Metro; RealtimeKit ESM chunks use dynamic import() that Metro cannot parse.
      // Force CJS entrypoints so `fly deploy` / `npm run build:web:pwa` succeed.
      if (moduleName === '@cloudflare/realtimekit-ui') {
        return { type: 'sourceFile', filePath: realtimekitUiCjs };
      }
      if (moduleName === '@cloudflare/realtimekit-react-ui') {
        return { type: 'sourceFile', filePath: realtimekitReactUiCjs };
      }
    }
    return context.resolveRequest(context, moduleName, platform);
  },
};

config.transformer = {
  ...config.transformer,
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: false,
      inlineRequires: true,
    },
  }),
};

module.exports = config;
