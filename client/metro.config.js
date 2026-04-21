// @ts-check
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { resolve: metroResolve } = require('metro-resolver');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = wrapWithReanimatedMetroConfig(getDefaultConfig(__dirname));

const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'expo-av') {
    return {
      type: 'sourceFile',
      filePath: path.resolve(__dirname, 'shims/expo-av.web.js'),
    };
  }
  if (typeof upstreamResolveRequest === 'function') {
    return upstreamResolveRequest(context, moduleName, platform);
  }
  return metroResolve(context, moduleName, platform);
};

/** Stop browsers (esp. embedded / aggressive cache) from serving stale web bundles in dev */
const upstreamEnhance = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const inner = upstreamEnhance
      ? upstreamEnhance(middleware, server)
      : middleware;
    return (req, res, next) => {
      const u = req.url || '';
      const looksLikeBundle =
        u.includes('.bundle') ||
        u.includes('AppEntry') ||
        u.includes('/_expo/static/js/');
      if (looksLikeBundle && !res.headersSent) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      return inner(req, res, next);
    };
  },
};

module.exports = config;
