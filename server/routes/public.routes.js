const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit, clientKey } = require('../rateLimit');
const { one, many, q } = require('../db');
const adminService = require('../adminService');
const analyticsService = require('../analyticsService');
const r2 = require('../r2Presign');
const { resolveWebTeamMembers } = require('../circleCrewDefaults');

function mountPublicRoutes(app, deps) {
  const { PORT, readPublicHomepageConfig } = deps;

app.get('/api/public/homepage', (_req, res) => {
  res.status(200).json(readPublicHomepageConfig());
});

app.get('/api/public/cms', async (_req, res) => {
  try {
    const data = await adminService.getCmsBundle();
    const downloadLinks = await adminService.getConfig('web.downloadLinks', []);
    const pricingPlans = await adminService.getConfig('web.pricingPlans', []);
    const faqItems = await adminService.getConfig('web.faqItems', []);
    const teamMembersRaw = await adminService.getConfig('web.teamMembers', []);
    const teamMembers = resolveWebTeamMembers(teamMembersRaw);
    return res.status(200).json({
      ok: true,
      data: {
        ...data,
        downloadLinks: Array.isArray(downloadLinks) ? downloadLinks : [],
        pricingPlans: Array.isArray(pricingPlans) ? pricingPlans : [],
        faqItems: Array.isArray(faqItems) ? faqItems : [],
        teamMembers,
      },
    });
  } catch (e) {
    console.error('[public cms]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/public/whats-new', async (_req, res) => {
  try {
    const items = await adminService.listPublicWhatsNewPosts({ limit: 40 });
    return res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[public whats-new]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/public/track', async (req, res) => {
  const body = req.body || {};
  const eventName = typeof body.eventName === 'string' ? body.eventName.trim() : '';
  const eventProps = body.eventProps && typeof body.eventProps === 'object' ? body.eventProps : {};
  if (!eventName) return res.status(400).json({ ok: false, error: 'missing_event_name' });
  try {
    await analyticsService.trackEvent({
      userId: null,
      eventName,
      payload: { ...eventProps, source: 'public_homepage' },
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[public track]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/**
 * Non-secret client hints from Fly secrets (voice worker URL, whether Gemini is configured).
 * Mirrors Expo `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` when stored as REALTIME_VOICE_WORKER_URL or EXPO_PUBLIC_* on this host.
 */
app.get('/api/public/client-features', (_req, res) => {
  const e = getServerEnv();
  return res.status(200).json({
    ok: true,
    realtimeVoiceWorkerUrl: e.realtimeVoiceWorkerUrl || null,
    geminiConfigured: Boolean(e.gemini.apiKey),
  });
});

/**
 * Best-effort country hint for first-launch UI language (no IP in response body).
 * Prefer Cloudflare `CF-IPCountry` when present.
 */
app.get('/api/client/locale-hint', (req, res) => {
  const rl = hit(`locale-hint:${clientKey(req)}`, { windowMs: 60_000, max: 60 });
  if (!rl.ok) {
    return res.status(429).json({ ok: false, error: 'rate_limited' });
  }
  const cf = req.headers['cf-ipcountry'];
  if (typeof cf === 'string' && cf.trim() && cf.trim() !== 'XX') {
    return res.status(200).json({ ok: true, country: cf.trim().toUpperCase().slice(0, 2) });
  }
  return res.status(200).json({ ok: true, country: null });
});
app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    service: 'circle',
    port: PORT,
    r2: r2.isR2Configured(),
    database: 'postgresql',
  });
});

function isPublicStatusPageHost(rawHost) {
  const h = String(rawHost || '').toLowerCase();
  if (h === 'status.thecircleplatform.org' || h.startsWith('status.')) return true;
  const listed = String(process.env.CIRCLE_STATUS_PAGE_HOST || '')
    .toLowerCase()
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (listed.includes(h)) return true;
  // Browsers often send Host: 127.0.0.1 even when the user typed localhost.
  if (listed.includes('localhost') && (h === '127.0.0.1' || h === '::1' || h === '[::1]')) return true;
  return false;
}

app.get('/', (req, res) => {
  const rawHost = String(req.get('host') || req.hostname || '').split(':')[0].toLowerCase();
  if (isPublicStatusPageHost(rawHost)) {
    let helpCenterUrl = '';
    const pub = String(getServerEnv().publicAppUrl || '').trim();
    try {
      const h = new URL(pub).hostname.toLowerCase();
      if (h === 'status.thecircleplatform.org' || h.startsWith('status.')) {
        helpCenterUrl = 'https://thecircleplatform.org';
      }
    } catch {
      /* ignore */
    }
    const html = buildPublicStatusPageHtml({
      displayHost: rawHost,
      publicAppUrl: getServerEnv().publicAppUrl,
      helpCenterUrl: helpCenterUrl || undefined,
      ...(() => {
        const m = resolveStatusMascot();
        return { mascotUrl: m.url, mascotIsDemo: m.isDemo };
      })(),
      r2Configured: r2.isR2Configured(),
    });
    return res.status(200).type('html').send(html);
  }

  res.status(200).type('html').send(`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Circle Backend Online</title>
<style>
body{font-family:Inter,system-ui,sans-serif;max-width:46rem;margin:2.5rem auto;padding:0 1rem;line-height:1.45;background:#020617;color:#e2e8f0}
.card{background:#0b1220;border:1px solid rgba(148,163,184,.2);border-radius:14px;padding:1rem 1.15rem;margin-bottom:.75rem}
.ok{color:#22c55e;font-weight:700}
code{background:#111827;padding:.1rem .36rem;border-radius:6px}
</style></head><body>
<h1>Circle Backend Online</h1>
<div class="card"><strong>Services</strong><div class="ok">API active</div><div class="ok">Voice Rooms active</div><div class="ok">WebSocket active</div></div>
<div class="card"><strong>Runtime</strong><div>Port: <code>${PORT}</code></div><div>HTTPS enforced: <code>${String(
    getServerEnv().forceHttps ? 'true' : 'false'
  )}</code></div></div>
<div class="card"><strong>Voice test room</strong><div>Use <code>POST /api/voice-rooms/test/ensure</code> (authenticated) to create/join <code>AI Circle Test Room</code>.</div></div>
<div class="card"><strong>Health</strong> <a href="/health">/health</a> · <a href="/circles">/circles</a></div>
<p style="opacity:.75;font-size:.9rem">Status-page layout is shown on <code>status.*</code> hosts (e.g. <code>status.thecircleplatform.org</code>). Set <code>CIRCLE_STATUS_PAGE_HOST=localhost</code> to preview locally.</p>
</body></html>`);
});
}

module.exports = { mountPublicRoutes };
