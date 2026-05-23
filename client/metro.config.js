const { getDefaultConfig } = require('expo/metro-config');
const os = require('os');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Faster dev resolution on large monorepos / Windows paths.
config.resolver.unstable_enablePackageExports = true;
config.cacheVersion = 'circle-v3';

// More parallel transforms on dev machines (big Android graphs were stalling ~50–60%).
const cpuCount = os.cpus()?.length ?? 4;
config.maxWorkers = Math.max(2, Math.min(6, cpuCount - 1));

if (process.platform === 'win32') {
  config.watcher = {
    ...config.watcher,
    healthCheck: { enabled: false },
  };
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
