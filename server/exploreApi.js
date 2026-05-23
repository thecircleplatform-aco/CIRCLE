/** Shared logging + guaranteed JSON for explore/discover routes. */

function logExploreHit(label, req) {
  const q = req?.query && typeof req.query === 'object' ? req.query : {};
  console.log(`[EXPLORE API HIT] ${label}`, req?.method || 'GET', req?.originalUrl || req?.url || '', {
    limit: q.limit,
    search: q.search ? String(q.search).slice(0, 40) : undefined,
    userId: req?.circleUserId ? String(req.circleUserId).slice(0, 12) : undefined,
  });
}

function safeExplorePayload(payload) {
  const base =
    payload && typeof payload === 'object' && !Array.isArray(payload) ? { ...payload } : { ok: true };
  if (base.ok !== false) base.ok = true;
  if (!Array.isArray(base.users)) base.users = [];
  if (!Array.isArray(base.circles)) base.circles = [];
  return base;
}

function sendExploreJson(res, label, payload, status = 200) {
  try {
    const body = safeExplorePayload(payload);
    const json = JSON.stringify(body);
    console.log(`[EXPLORE API SEND] ${label} status=${status} bytes=${json.length}`);
    if (!res.headersSent) {
      res.status(status).type('application/json').send(json);
    }
  } catch (err) {
    console.error(`[EXPLORE API SEND FAIL] ${label}`, err);
    if (!res.headersSent) {
      res.status(500).json({ ok: false, error: 'server_error', users: [], circles: [] });
    }
  }
}

function sendExploreError(res, label, err, status = 500) {
  console.error(`[EXPLORE API ERROR] ${label}`, err);
  sendExploreJson(res, label, { ok: false, error: 'server_error' }, status);
}

module.exports = { logExploreHit, sendExploreJson, sendExploreError, safeExplorePayload };
