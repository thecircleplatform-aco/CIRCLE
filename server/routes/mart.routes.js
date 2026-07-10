const { requireAuth } = require('../authMiddleware');
const martService = require('../martService');
const circleCatalogService = require('../circleCatalogService');

function mountMartRoutes(app) {
  app.get('/api/mart/listings', requireAuth(), async (req, res) => {
    try {
      const limit = Number(req.query.limit) || 40;
      const type =
        typeof req.query.type === 'string' && req.query.type.trim()
          ? martService.normalizeListingType(req.query.type)
          : null;
      const featuredOnly = String(req.query.featured || '') === '1';
      const listings = await martService.listPublicListings({ type, limit, featuredOnly });
      return res.status(200).json({ ok: true, listings });
    } catch (e) {
      console.error('[mart listings GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/listings/mine', requireAuth(), async (req, res) => {
    try {
      const listings = await martService.listMyListings(req.circleUserId);
      return res.status(200).json({ ok: true, listings });
    } catch (e) {
      console.error('[mart listings mine]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/seller/quota', requireAuth(), async (req, res) => {
    try {
      const quota = await martService.getSellerQuota(req.circleUserId);
      return res.status(200).json({ ok: true, quota });
    } catch (e) {
      console.error('[mart seller quota]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/seller/account', requireAuth(), async (req, res) => {
    try {
      const account = await martService.getSellerAccount(req.circleUserId);
      return res.status(200).json({ ok: true, account });
    } catch (e) {
      console.error('[mart seller account]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/seller/connect', requireAuth(), async (req, res) => {
    try {
      const out = await martService.startSellerConnect(req.circleUserId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      console.error('[mart seller connect]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/seller/connect/complete-demo', requireAuth(), async (req, res) => {
    try {
      const body = req.body || {};
      const account = await martService.completeSellerConnectDemo(req.circleUserId, {
        last4: typeof body.last4 === 'string' ? body.last4.slice(-4) : '4242',
        brand: typeof body.brand === 'string' ? body.brand : 'visa',
      });
      return res.status(200).json({ ok: true, account });
    } catch (e) {
      console.error('[mart seller connect demo]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/listings/:listingId', requireAuth(), async (req, res) => {
    try {
      const listing = await martService.getListingById(req.params.listingId, { incrementView: true });
      if (!listing) return res.status(404).json({ ok: false, error: 'not_found' });
      if (listing.status !== 'approved' && listing.builderUserId !== req.circleUserId) {
        return res.status(404).json({ ok: false, error: 'not_found' });
      }
      return res.status(200).json({ ok: true, listing });
    } catch (e) {
      console.error('[mart listing GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/listings', requireAuth(), async (req, res) => {
    try {
      const listing = await martService.createListing(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, listing });
    } catch (e) {
      if (e.code === 'LISTING_LIMIT') {
        return res.status(403).json({ ok: false, error: 'listing_limit', quota: e.quota });
      }
      if (e.code === 'BAD_REQUEST') {
        return res.status(400).json({ ok: false, error: 'bad_request' });
      }
      console.error('[mart listings POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/circle-catalog', requireAuth(), async (req, res) => {
    try {
      const items = await circleCatalogService.listPublishedCatalog();
      const installs = await circleCatalogService.listMyInstalls(req.circleUserId);
      const installedKinds = new Set(installs.map((i) => i.kind));
      return res.status(200).json({
        ok: true,
        items: items.map((item) => ({ ...item, installed: installedKinds.has(item.kind) })),
      });
    } catch (e) {
      console.error('[mart circle-catalog GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/circle-catalog/trending', requireAuth(), async (req, res) => {
    try {
      const limit = Number(req.query.limit) || 12;
      const items = await circleCatalogService.listTrendingCatalog({ limit });
      const installs = await circleCatalogService.listMyInstalls(req.circleUserId);
      const installedKinds = new Set(installs.map((i) => i.kind));
      return res.status(200).json({
        ok: true,
        items: items.map((item) => ({ ...item, installed: installedKinds.has(item.kind) })),
      });
    } catch (e) {
      console.error('[mart circle-catalog trending GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/circle-catalog/:catalogId/context', requireAuth(), async (req, res) => {
    try {
      const out = await circleCatalogService.getCatalogItemContext(
        req.params.catalogId,
        req.circleUserId
      );
      const installs = await circleCatalogService.listMyInstalls(req.circleUserId);
      const installedKinds = new Set(installs.map((i) => i.kind));
      return res.status(200).json({
        ok: true,
        ...out,
        item: { ...out.item, installed: installedKinds.has(out.item.kind) },
      });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      console.error('[mart circle-catalog context GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/circle-catalog/:catalogId/reviews', requireAuth(), async (req, res) => {
    try {
      const review = await circleCatalogService.upsertCatalogReview(
        req.circleUserId,
        req.params.catalogId,
        req.body || {}
      );
      return res.status(200).json({ ok: true, review });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      console.error('[mart circle-catalog reviews POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/circle-catalog/:catalogId/comments', requireAuth(), async (req, res) => {
    try {
      const comment = await circleCatalogService.postCatalogComment(
        req.circleUserId,
        req.params.catalogId,
        req.body?.body ?? ''
      );
      return res.status(200).json({ ok: true, comment });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      console.error('[mart circle-catalog comments POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/circle-installs/mine', requireAuth(), async (req, res) => {
    try {
      const installs = await circleCatalogService.listMyInstalls(req.circleUserId);
      return res.status(200).json({ ok: true, installs });
    } catch (e) {
      console.error('[mart circle-installs mine]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/circle-catalog/:catalogId/install', requireAuth(), async (req, res) => {
    try {
      const out = await circleCatalogService.installCatalogItem(
        req.circleUserId,
        req.params.catalogId,
        req.body?.config || {}
      );
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      console.error('[mart circle-catalog install]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.delete('/api/mart/circle-catalog/:catalogId/install', requireAuth(), async (req, res) => {
    try {
      await circleCatalogService.uninstallCatalogItem(req.circleUserId, req.params.catalogId);
      return res.status(200).json({ ok: true });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      console.error('[mart circle-catalog uninstall]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/circle-catalog/:catalogId/update', requireAuth(), async (req, res) => {
    try {
      const out = await circleCatalogService.refreshCatalogInstall(
        req.circleUserId,
        req.params.catalogId
      );
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      console.error('[mart circle-catalog update]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/saved-messages', requireAuth(), async (req, res) => {
    try {
      const items = await circleCatalogService.listSavedMessagesFeed(req.circleUserId, {
        limit: Number(req.query.limit) || 120,
      });
      return res.status(200).json({ ok: true, items });
    } catch (e) {
      console.error('[mart saved-messages GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/saved-messages/notes', requireAuth(), async (req, res) => {
    try {
      const item = await circleCatalogService.postSavedMessageNote(
        req.circleUserId,
        req.body?.body ?? ''
      );
      return res.status(200).json({ ok: true, item });
    } catch (e) {
      if (e.code === 'NO_INSTALL') return res.status(403).json({ ok: false, error: 'no_install' });
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      console.error('[mart saved-messages notes POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/saved-messages', requireAuth(), async (req, res) => {
    try {
      const item = await circleCatalogService.saveMessageRef(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, item });
    } catch (e) {
      if (e.code === 'NO_INSTALL') return res.status(403).json({ ok: false, error: 'no_install' });
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      console.error('[mart saved-messages POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/pinned-messages', requireAuth(), async (req, res) => {
    try {
      const items = await circleCatalogService.listPinnedMessageRefs(req.circleUserId, {
        limit: Number(req.query.limit) || 80,
      });
      return res.status(200).json({ ok: true, items });
    } catch (e) {
      console.error('[mart pinned-messages GET]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.post('/api/mart/pinned-messages', requireAuth(), async (req, res) => {
    try {
      const item = await circleCatalogService.pinMessageRef(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, item });
    } catch (e) {
      if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
      console.error('[mart pinned-messages POST]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.delete('/api/mart/pinned-messages', requireAuth(), async (req, res) => {
    try {
      const chatId = req.body?.chatId || req.query.chatId;
      const messageId = req.body?.messageId || req.query.messageId;
      await circleCatalogService.unpinMessageRef(req.circleUserId, { chatId, messageId });
      return res.status(200).json({ ok: true });
    } catch (e) {
      console.error('[mart pinned-messages DELETE]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  app.get('/api/mart/pinned-messages/check', requireAuth(), async (req, res) => {
    try {
      const chatId = String(req.query.chatId || '');
      const messageId = String(req.query.messageId || '');
      const pinned = await circleCatalogService.isMessagePinned(req.circleUserId, chatId, messageId);
      return res.status(200).json({ ok: true, pinned });
    } catch (e) {
      console.error('[mart pinned-messages check]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });
}

module.exports = { mountMartRoutes };
