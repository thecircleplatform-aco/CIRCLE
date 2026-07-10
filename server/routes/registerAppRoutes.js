/**
 * Mounts domain route modules (split from legacy monolith).
 */
const { mountPublicRoutes } = require('./public.routes');
const { mountShopRoutes } = require('./shop.routes');
const { mountExploreRoutes } = require('./explore.routes');
const { mountVoiceRoutes } = require('./voice.routes');
const { mountDropsRoutes } = require('./drops.routes');
const { mountAppRoutes } = require('./app.routes');
const { mountMartRoutes } = require('./mart.routes');

function registerAppRoutes(app, deps) {
  mountPublicRoutes(app, deps);
  mountShopRoutes(app, deps);
  mountMartRoutes(app, deps);
  mountExploreRoutes(app, deps);
  mountVoiceRoutes(app, deps);
  mountDropsRoutes(app, deps);
  mountAppRoutes(app, deps);
}

module.exports = { registerAppRoutes };
