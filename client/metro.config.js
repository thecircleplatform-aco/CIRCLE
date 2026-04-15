// @ts-check
const { getDefaultConfig } = require('expo/metro-config');
const { wrapWithReanimatedMetroConfig } = require('react-native-reanimated/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = wrapWithReanimatedMetroConfig(getDefaultConfig(__dirname));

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
