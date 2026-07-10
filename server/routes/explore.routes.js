const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit } = require('../rateLimit');
const { one, many, q } = require('../db');
const creatorStudioService = require('../creatorStudioService');
const circleSpaceService = require('../circleSpaceService');
const adminService = require('../adminService');
const { logExploreHit, sendExploreJson, sendExploreError } = require('../exploreApi');

function mountExploreRoutes(app, deps) {
  const { PORT, getCircleSocketIo, emitProfileCircleStatsUpdate, readPublicHomepageConfig } = deps;

app.get('/api/circles', requireAuth(), async (req, res) => {
  const label = 'circles_discover';
  logExploreHit(label, req);
  try {
    const limit = Number(req.query.limit) || 10;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const circles = await circleSpaceService.listDiscoverCircles(req.circleUserId, { limit, search });
    sendExploreJson(res, label, { ok: true, circles: Array.isArray(circles) ? circles : [] });
  } catch (e) {
    sendExploreError(res, label, e);
  }
});

app.get('/api/circles/handles/check', requireAuth(), async (req, res) => {
  try {
    const slug = typeof req.query.slug === 'string' ? req.query.slug : '';
    const out = await adminService.isCircleSlugAvailable(slug);
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[circles handle check]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/my-circles', requireAuth(), async (req, res) => {
  try {
    const circles = await adminService.listUserAdminCircles(req.circleUserId, {
      limit: Number(req.query.limit) || 80,
    });
    return res.status(200).json({ ok: true, circles });
  } catch (e) {
    console.error('[creator studio my circles]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/public-circles/publish', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_publish:${req.circleUserId}`, { windowMs: 60_000, max: 8 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const body = req.body || {};
    const circle = await adminService.publishPublicCircleFromStudio({
      actorUserId: req.circleUserId,
      slug: body.slug,
      name: body.name,
      info: body.info,
      about: body.about,
      iconUrl: body.iconUrl,
      safety: body.safety,
      ghostEnabled: body.ghostEnabled !== false,
    });
    return res.status(200).json({ ok: true, circle, certificate: circle.certificate || null });
  } catch (e) {
    if (e.code === 'SLUG_UNAVAILABLE') {
      return res.status(409).json({ ok: false, error: 'slug_unavailable', reason: e.reason || null });
    }
    if (e.code === 'LIMIT_REACHED') {
      return res.status(409).json({ ok: false, error: 'limit_reached' });
    }
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[creator studio publish]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/my-application', requireAuth(), async (req, res) => {
  try {
    const application = await creatorStudioService.getMyApplication(req.circleUserId);
    res.status(200).json({ ok: true, application });
  } catch (e) {
    console.error('[creator studio my application]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/eligibility', requireAuth(), async (req, res) => {
  try {
    const out = await creatorStudioService.getEligibility(req.circleUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[creator studio eligibility]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/portal', requireAuth(), async (req, res) => {
  try {
    const out = await creatorStudioService.getPortal(req.circleUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[creator studio portal]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/creator-studio/draft', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_draft:${req.circleUserId}`, { windowMs: 60_000, max: 20 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.saveDraft(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[creator studio draft]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/submit', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_submit:${req.circleUserId}`, { windowMs: 60_000, max: 6 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.submitFinal(req.circleUserId);
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'ALREADY_APPROVED') return res.status(409).json({ ok: false, error: 'already_approved' });
    console.error('[creator studio submit]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.delete('/api/creator-studio/application', requireAuth(), async (req, res) => {
  try {
    await creatorStudioService.deleteMyApplication(req.circleUserId);
    return res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'TOO_LATE') return res.status(409).json({ ok: false, error: 'too_late' });
    console.error('[creator studio delete]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/apply', requireAuth(), async (req, res) => {
  const lim = hit(`creator_studio_apply:${req.circleUserId}`, { windowMs: 60_000, max: 6 });
  if (!lim.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
  }
  try {
    const application = await creatorStudioService.submitApplication(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, application });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'ALREADY_APPROVED') return res.status(409).json({ ok: false, error: 'already_approved' });
    console.error('[creator studio apply]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/creator-studio/circles', requireAuth(), async (req, res) => {
  try {
    const circles = await adminService.listCreatorAssignedCircles(req.circleUserId, {
      limit: Number(req.query.limit) || 80,
    });
    return res.status(200).json({ ok: true, circles });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[creator studio circles list]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/creator-studio/circles', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circle = await adminService.createCircleAsCreator({
      actorUserId: req.circleUserId,
      id: body.id,
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    return res.status(200).json({ ok: true, circle });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[creator studio circles create]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.put('/api/creator-studio/circles/:circleId', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circle = await adminService.updateAssignedCircleAsCreator(req.circleUserId, req.params.circleId, {
      slug: body.slug,
      title: body.title,
      sortOrder: body.sortOrder,
      iconUrl: body.iconUrl,
      bannerUrl: body.bannerUrl,
      rulesText: body.rulesText,
    });
    return res.status(200).json({ ok: true, circle });
  } catch (e) {
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[creator studio circles update]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

}

module.exports = { mountExploreRoutes };
