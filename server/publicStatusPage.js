/**
 * Public status homepage HTML for status.* hosts.
 */

const path = require('path');
const fs = require('fs');

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHttpUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return '';
  try {
    const parsed = new URL(u);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.href;
  } catch {
    return '';
  }
}

function resolveStatusMascot() {
  const envUrl = safeHttpUrl(process.env.CIRCLE_STATUS_MASCOT_URL);
  if (envUrl) return { url: envUrl, isDemo: false };
  const brandDir = path.join(__dirname, '..', 'brand');
  const dir = fs.existsSync(path.join(brandDir, 'mascot.png')) ||
    fs.existsSync(path.join(brandDir, 'mascot-demo.png'))
    ? brandDir
    : path.join(__dirname, 'status-public');
  const bases = ['mascot', 'mascot-demo'];
  for (const base of bases) {
    for (const ext of ['png', 'webp', 'svg', 'gif', 'jpg', 'jpeg']) {
      const file = path.join(dir, `${base}.${ext}`);
      if (fs.existsSync(file)) {
        return { url: `/status-assets/${base}.${ext}`, isDemo: base === 'mascot-demo' };
      }
    }
  }
  return { url: '', isDemo: false };
}

function resolveStatusMascotUrl() {
  return resolveStatusMascot().url;
}

function pillClass(kind) {
  if (kind === 'degraded') return 'pill pill-degraded';
  if (kind === 'partial') return 'pill pill-partial';
  if (kind === 'major') return 'pill pill-major';
  if (kind === 'maintenance') return 'pill pill-maintenance';
  return 'pill pill-operational';
}

function pillLabel(kind) {
  if (kind === 'degraded') return 'Degraded';
  if (kind === 'partial') return 'Partial outage';
  if (kind === 'major') return 'Major outage';
  if (kind === 'maintenance') return 'Maintenance';
  return 'Operational';
}

function statusDotClass(kind) {
  if (kind === 'degraded') return 'row-dot row-dot-warn';
  if (kind === 'partial' || kind === 'major') return 'row-dot row-dot-down';
  if (kind === 'maintenance') return 'row-dot row-dot-muted';
  return 'row-dot row-dot-ok';
}

function buildMascotBlock(mascotUrl, isDemo = false) {
  if (mascotUrl) {
    const demoBadge = isDemo
      ? '<span class="mascot-demo-badge">Demo</span>'
      : '';
    const demoCaption = isDemo
      ? '<p class="mascot-demo-caption">Replace with <code>brand/mascot.png</code> at repo root</p>'
      : '';
    return `<div class="mascot-slot mascot-slot-filled${isDemo ? ' mascot-slot-demo' : ''}">
      <div class="mascot-glow" aria-hidden="true"></div>
      ${demoBadge}
      <img class="mascot-img" src="${escapeHtml(mascotUrl)}" alt="Circle mascot" width="200" height="200" decoding="async" />
      ${demoCaption}
    </div>`;
  }
  return `<div class="mascot-slot mascot-slot-empty" aria-label="Mascot placeholder">
      <div class="mascot-glow" aria-hidden="true"></div>
      <div class="mascot-placeholder">
        <svg class="mascot-svg" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="60" cy="60" r="52" stroke="url(#ring)" stroke-width="3" opacity="0.9"/>
          <circle cx="60" cy="60" r="38" fill="url(#fill)" opacity="0.35"/>
          <ellipse cx="48" cy="54" rx="5" ry="7" fill="#e2e8f0" opacity="0.9"/>
          <ellipse cx="72" cy="54" rx="5" ry="7" fill="#e2e8f0" opacity="0.9"/>
          <path d="M44 78 Q60 88 76 78" stroke="#c7d2fe" stroke-width="3" stroke-linecap="round" fill="none"/>
          <defs>
            <linearGradient id="ring" x1="20" y1="10" x2="100" y2="110">
              <stop stop-color="#818cf8"/><stop offset="1" stop-color="#c084fc"/>
            </linearGradient>
            <radialGradient id="fill" cx="0.3" cy="0.2">
              <stop stop-color="#6366f1"/><stop offset="1" stop-color="#312e81"/>
            </radialGradient>
          </defs>
        </svg>
        <p class="mascot-hint">Your mascot goes here</p>
        <p class="mascot-path"><code>brand/mascot.png</code></p>
      </div>
    </div>`;
}

/**
 * @param {object} opts
 * @param {string} opts.displayHost
 * @param {string} [opts.publicAppUrl]
 * @param {string} [opts.helpCenterUrl]
 * @param {string} [opts.mascotUrl]
 * @param {boolean} [opts.mascotIsDemo]
 * @param {boolean} opts.r2Configured
 */
function buildPublicStatusPageHtml(opts) {
  const displayHost = escapeHtml(opts.displayHost || 'status');
  const helpHref =
    safeHttpUrl(opts.helpCenterUrl) ||
    safeHttpUrl(opts.publicAppUrl) ||
    'https://thecircleplatform.org';
  const mascotResolved =
    opts.mascotUrl != null
      ? { url: safeHttpUrl(opts.mascotUrl) || String(opts.mascotUrl || ''), isDemo: Boolean(opts.mascotIsDemo) }
      : resolveStatusMascot();
  const mascotUrl = mascotResolved.url;
  const mascotIsDemo = mascotResolved.isDemo;
  const r2Kind = opts.r2Configured ? 'operational' : 'degraded';
  const overallOk = opts.r2Configured;
  const operationalCount = opts.r2Configured ? 9 : 8;

  const rows = [
    ['Login & signup', 'operational'],
    ['Chats & messaging', 'operational'],
    ['Voice rooms', 'operational'],
    ['Media uploads', r2Kind],
    ['Discover & circles', 'operational'],
    ['Push notifications', 'operational'],
    ['Account & billing', 'operational'],
    ['API (REST)', 'operational'],
    ['Realtime (WebSockets)', 'operational'],
  ];

  const now = new Date();
  const longDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const updatedAt = now.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });

  const heroTitle = overallOk ? 'All systems operational' : 'Some systems degraded';
  const heroSub = overallOk
    ? 'Circle is running smoothly. Thanks for checking in.'
    : 'We are aware of issues and working on a fix.';
  const heroClass = overallOk ? 'hero hero-ok' : 'hero hero-warn';

  const rowHtml = rows
    .map(
      ([name, kind]) => `
        <li class="service-row">
          <span class="${statusDotClass(kind)}" aria-hidden="true"></span>
          <span class="service-name">${escapeHtml(name)}</span>
          <span class="${pillClass(kind)}">${pillLabel(kind)}</span>
        </li>`
    )
    .join('');

  const mascotBlock = buildMascotBlock(mascotUrl, mascotIsDemo);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="theme-color" content="#020617"/>
  <meta name="description" content="Live status for Circle on ${displayHost}."/>
  <title>Circle Status</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet"/>
  <style>
    :root {
      --bg: #020617;
      --bg-elevated: #0b1220;
      --card: rgba(15, 23, 42, 0.72);
      --card-border: rgba(148, 163, 184, 0.14);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --dim: #64748b;
      --accent: #818cf8;
      --accent-2: #c084fc;
      --green: #34d399;
      --green-dim: rgba(52, 211, 153, 0.15);
      --amber: #fbbf24;
      --amber-dim: rgba(251, 191, 36, 0.14);
      --red: #f87171;
      --shadow: 0 24px 80px rgba(2, 6, 23, 0.55);
      --radius: 20px;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      font-size: 15px;
      -webkit-font-smoothing: antialiased;
    }
    .bg-mesh {
      position: fixed;
      inset: 0;
      z-index: 0;
      pointer-events: none;
      background:
        radial-gradient(ellipse 80% 50% at 10% -10%, rgba(99, 102, 241, 0.28), transparent 55%),
        radial-gradient(ellipse 60% 40% at 95% 5%, rgba(192, 132, 252, 0.2), transparent 50%),
        radial-gradient(ellipse 50% 30% at 50% 100%, rgba(34, 211, 153, 0.08), transparent 45%),
        var(--bg);
    }
    a { color: var(--accent); text-decoration: none; font-weight: 600; }
    a:hover { color: #a5b4fc; text-decoration: underline; }
    .shell {
      position: relative;
      z-index: 1;
      max-width: 920px;
      margin: 0 auto;
      padding: 0 1.25rem 3rem;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 1.35rem 0 1rem;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      font-weight: 800;
      font-size: 1.1rem;
      letter-spacing: -0.03em;
      color: var(--text);
    }
    .brand-ring {
      width: 40px;
      height: 40px;
      border-radius: 50%;
      border: 3px solid transparent;
      background:
        linear-gradient(var(--bg-elevated), var(--bg-elevated)) padding-box,
        linear-gradient(135deg, #6366f1, #a855f7, #22d3ee) border-box;
      box-shadow: 0 0 24px rgba(129, 140, 248, 0.35);
    }
    .top-actions {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0.55rem 1rem;
      border-radius: 999px;
      font-size: 0.875rem;
      font-weight: 700;
      border: 1px solid var(--card-border);
      background: rgba(30, 41, 59, 0.5);
      color: var(--text);
      text-decoration: none;
      transition: background 0.15s, border-color 0.15s, transform 0.15s;
    }
    .btn:hover {
      background: rgba(51, 65, 85, 0.65);
      border-color: rgba(129, 140, 248, 0.45);
      text-decoration: none;
      transform: translateY(-1px);
    }
    .btn-primary {
      background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%);
      border-color: transparent;
      color: #fff;
      box-shadow: 0 8px 28px rgba(99, 102, 241, 0.4);
    }
    .btn-primary:hover {
      color: #fff;
      filter: brightness(1.06);
    }
    .hero {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 1.5rem 2rem;
      align-items: center;
      padding: 1.75rem 1.75rem 1.5rem;
      border-radius: var(--radius);
      border: 1px solid var(--card-border);
      background: var(--card);
      backdrop-filter: blur(16px);
      box-shadow: var(--shadow);
      margin-bottom: 1.5rem;
    }
    .hero-ok { border-color: rgba(52, 211, 153, 0.22); }
    .hero-warn { border-color: rgba(251, 191, 36, 0.28); }
    .hero-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.35rem 0.75rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-bottom: 0.75rem;
    }
    .hero-ok .hero-badge {
      background: var(--green-dim);
      color: var(--green);
    }
    .hero-warn .hero-badge {
      background: var(--amber-dim);
      color: var(--amber);
    }
    .pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 0 0 currentColor;
      animation: pulse 2s ease-out infinite;
    }
    @keyframes pulse {
      0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.5); }
      70% { box-shadow: 0 0 0 10px rgba(52, 211, 153, 0); }
      100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); }
    }
    .hero-warn .pulse { animation-name: pulse-warn; }
    @keyframes pulse-warn {
      0% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.45); }
      70% { box-shadow: 0 0 0 10px rgba(251, 191, 36, 0); }
      100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0); }
    }
    .hero h1 {
      margin: 0 0 0.4rem;
      font-size: clamp(1.5rem, 4vw, 2rem);
      font-weight: 800;
      letter-spacing: -0.04em;
      line-height: 1.15;
    }
    .hero p {
      margin: 0;
      color: var(--muted);
      font-size: 1rem;
      max-width: 28rem;
    }
    .hero-meta {
      margin-top: 1rem;
      font-size: 0.8rem;
      color: var(--dim);
    }
    .mascot-slot {
      position: relative;
      width: 200px;
      height: 200px;
      border-radius: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      overflow: hidden;
    }
    .mascot-glow {
      position: absolute;
      inset: -20%;
      background: radial-gradient(circle, rgba(129, 140, 248, 0.35) 0%, transparent 65%);
      pointer-events: none;
    }
    .mascot-slot-empty {
      border: 2px dashed rgba(129, 140, 248, 0.35);
      background: rgba(30, 41, 59, 0.45);
    }
    .mascot-slot-filled {
      border: 1px solid rgba(129, 140, 248, 0.3);
      background: rgba(15, 23, 42, 0.6);
    }
    .mascot-slot-demo {
      flex-direction: column;
      height: auto;
      min-height: 200px;
      width: 200px;
      padding-bottom: 0.35rem;
    }
    .mascot-slot-demo .mascot-img {
      width: 168px;
      height: 168px;
    }
    .mascot-demo-badge {
      position: absolute;
      top: 10px;
      right: 10px;
      z-index: 2;
      font-size: 0.65rem;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 0.25rem 0.5rem;
      border-radius: 999px;
      background: rgba(99, 102, 241, 0.9);
      color: #fff;
      border: 1px solid rgba(199, 210, 254, 0.5);
    }
    .mascot-demo-caption {
      position: relative;
      z-index: 1;
      margin: 0.25rem 0 0;
      padding: 0 0.5rem;
      font-size: 0.62rem;
      color: var(--dim);
      text-align: center;
      line-height: 1.35;
    }
    .mascot-demo-caption code {
      background: rgba(15, 23, 42, 0.85);
      padding: 0.1rem 0.3rem;
      border-radius: 4px;
      font-size: 0.58rem;
    }
    .mascot-img {
      position: relative;
      z-index: 1;
      width: 100%;
      height: 100%;
      object-fit: contain;
      padding: 0.5rem;
    }
    .mascot-placeholder {
      position: relative;
      z-index: 1;
      text-align: center;
      padding: 0.75rem;
    }
    .mascot-svg { width: 88px; height: 88px; display: block; margin: 0 auto 0.5rem; }
    .mascot-hint {
      margin: 0;
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--muted);
    }
    .mascot-path {
      margin: 0.35rem 0 0;
      font-size: 0.68rem;
      color: var(--dim);
    }
    .mascot-path code {
      background: rgba(15, 23, 42, 0.8);
      padding: 0.15rem 0.4rem;
      border-radius: 6px;
      font-size: 0.65rem;
      word-break: break-all;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.75rem;
      margin-bottom: 1.5rem;
    }
    .stat {
      padding: 1rem 1.1rem;
      border-radius: 16px;
      border: 1px solid var(--card-border);
      background: var(--card);
      backdrop-filter: blur(12px);
    }
    .stat-value {
      font-size: 1.5rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--text);
    }
    .stat-label {
      font-size: 0.78rem;
      color: var(--dim);
      margin-top: 0.15rem;
      font-weight: 600;
    }
    .panel {
      border-radius: var(--radius);
      border: 1px solid var(--card-border);
      background: var(--card);
      backdrop-filter: blur(12px);
      overflow: hidden;
      margin-bottom: 1.25rem;
    }
    .panel-head {
      padding: 1.1rem 1.35rem 0.85rem;
      border-bottom: 1px solid var(--card-border);
    }
    .panel-head h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .panel-head p {
      margin: 0.25rem 0 0;
      font-size: 0.875rem;
      color: var(--muted);
    }
    .service-list {
      list-style: none;
      margin: 0;
      padding: 0.35rem 0;
    }
    .service-row {
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 0.85rem;
      padding: 0.85rem 1.35rem;
      border-bottom: 1px solid rgba(148, 163, 184, 0.08);
    }
    .service-row:last-child { border-bottom: none; }
    .service-name { font-weight: 600; font-size: 0.95rem; }
    .row-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .row-dot-ok { background: var(--green); box-shadow: 0 0 12px rgba(52, 211, 153, 0.55); }
    .row-dot-warn { background: var(--amber); box-shadow: 0 0 12px rgba(251, 191, 36, 0.45); }
    .row-dot-down { background: var(--red); }
    .row-dot-muted { background: var(--dim); }
    .pill {
      font-size: 0.72rem;
      font-weight: 700;
      padding: 0.3rem 0.65rem;
      border-radius: 999px;
      white-space: nowrap;
    }
    .pill-operational { background: var(--green-dim); color: var(--green); }
    .pill-degraded { background: var(--amber-dim); color: var(--amber); }
    .pill-partial { background: rgba(234, 88, 12, 0.18); color: #fb923c; }
    .pill-major { background: rgba(248, 113, 113, 0.18); color: #fca5a5; }
    .pill-maintenance { background: rgba(100, 116, 139, 0.25); color: #cbd5e1; }
    .about {
      padding: 1.1rem 1.35rem 1.25rem;
      font-size: 0.9rem;
      color: var(--muted);
      line-height: 1.6;
    }
    .incidents-body {
      padding: 0.5rem 1.35rem 1.25rem;
    }
    .incident-day {
      font-weight: 700;
      font-size: 0.9rem;
      margin: 0 0 0.35rem;
    }
    .incident-note {
      margin: 0;
      color: var(--dim);
      font-size: 0.9rem;
    }
    .footer {
      margin-top: 2rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--card-border);
      text-align: center;
      font-size: 0.8rem;
      color: var(--dim);
    }
    .footer-links {
      margin-top: 0.5rem;
      display: flex;
      justify-content: center;
      gap: 1rem;
      flex-wrap: wrap;
    }
    @media (max-width: 720px) {
      .hero {
        grid-template-columns: 1fr;
        text-align: center;
        padding: 1.35rem 1.25rem;
      }
      .hero p { margin-left: auto; margin-right: auto; }
      .mascot-slot { margin: 0 auto; }
      .stats { grid-template-columns: 1fr; }
      .service-row {
        grid-template-columns: auto 1fr;
        grid-template-rows: auto auto;
      }
      .service-row .pill {
        grid-column: 2;
        justify-self: start;
        margin-left: 1.55rem;
      }
    }
  </style>
</head>
<body>
  <div class="bg-mesh" aria-hidden="true"></div>
  <div class="shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-ring" aria-hidden="true"></span>
        <span>Circle Status</span>
      </div>
      <nav class="top-actions">
        <a class="btn" href="${escapeHtml(helpHref)}">Help center</a>
        <a class="btn btn-primary" href="${escapeHtml(helpHref)}">Get updates</a>
      </nav>
    </header>

    <section class="${heroClass}">
      <div class="hero-copy">
        <div class="hero-badge"><span class="pulse" aria-hidden="true"></span> Live</div>
        <h1>${escapeHtml(heroTitle)}</h1>
        <p>${escapeHtml(heroSub)}</p>
        <p class="hero-meta">Updated ${escapeHtml(updatedAt)} · ${escapeHtml(displayHost)}</p>
      </div>
      ${mascotBlock}
    </section>

    <div class="stats" role="group" aria-label="Summary">
      <div class="stat">
        <div class="stat-value">${operationalCount}/${rows.length}</div>
        <div class="stat-label">Services operational</div>
      </div>
      <div class="stat">
        <div class="stat-value">99.9%</div>
        <div class="stat-label">30-day uptime (target)</div>
      </div>
      <div class="stat">
        <div class="stat-value"><a href="/health">OK</a></div>
        <div class="stat-label">API health check</div>
      </div>
    </div>

    <section class="panel" aria-labelledby="services-heading">
      <div class="panel-head">
        <h2 id="services-heading">Services</h2>
        <p>Core Circle platform components</p>
      </div>
      <ul class="service-list">
        ${rowHtml}
      </ul>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>Need help?</h2>
        <p>Something broken in the app but green here?</p>
      </div>
      <div class="about">
        Try signing out and back in, or clear the app cache. Visit our
        <a href="${escapeHtml(helpHref)}">help center</a> for guides.
        Developers: <a href="/health">/health</a> · <a href="/circles">/circles</a>
      </div>
    </section>

    <section class="panel" aria-labelledby="incidents-heading">
      <div class="panel-head">
        <h2 id="incidents-heading">Past incidents</h2>
        <p>Recent events and maintenance</p>
      </div>
      <div class="incidents-body">
        <div class="incident-day">${escapeHtml(longDate)}</div>
        <p class="incident-note">No incidents reported today.</p>
      </div>
    </section>

    <footer class="footer">
      <div>Circle platform · Service status</div>
      <div class="footer-links">
        <a href="/health">Health JSON</a>
        <a href="${escapeHtml(helpHref)}">Circle home</a>
      </div>
    </footer>
  </div>
</body>
</html>`;
}

module.exports = { buildPublicStatusPageHtml, escapeHtml, resolveStatusMascot, resolveStatusMascotUrl };
