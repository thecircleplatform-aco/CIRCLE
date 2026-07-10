const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit } = require('../rateLimit');
const { one, many, q } = require('../db');
const licenseService = require('../licenseService');
const { userHasFeature, listEntitlementsForUser } = require('../billing/entitlements');

function mountShopRoutes(app, deps) {
  const { PORT, getCircleSocketIo, emitProfileCircleStatsUpdate, readPublicHomepageConfig } = deps;

app.post('/api/licenses/purchase', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const out = await licenseService.purchaseFeatureLicense({
      userId: req.circleUserId,
      featureIds: body.featureIds,
      packageId: body.packageId,
    });
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'UNAUTHORIZED') return res.status(401).json({ ok: false, error: 'unauthorized' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[license purchase]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/licenses/mine', requireAuth(), async (req, res) => {
  try {
    const items = await licenseService.listMyLicenses({ userId: req.circleUserId });
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[licenses mine]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/entitlements/mine', requireAuth(), async (req, res) => {
  try {
    const items = await listEntitlementsForUser(req.circleUserId);
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[entitlements mine]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});
}

module.exports = { mountShopRoutes };
