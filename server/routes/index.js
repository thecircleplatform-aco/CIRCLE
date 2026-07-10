const { registerAppRoutes } = require('./registerAppRoutes');

/**
 * Mount domain HTTP routes extracted from the legacy server.js monolith.
 */
function mountDomainRoutes(app, deps) {
  registerAppRoutes(app, deps);
}

module.exports = { mountDomainRoutes, registerAppRoutes };
