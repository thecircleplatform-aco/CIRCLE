/**
 * Public status homepage HTML (Statuspage / canvastatus-style) for status.* hosts.
 */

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

function pillClass(kind) {
  if (kind === 'degraded') return 'pill pill-degraded';
  if (kind === 'partial') return 'pill pill-partial';
  if (kind === 'major') return 'pill pill-major';
  if (kind === 'maintenance') return 'pill pill-maintenance';
  return 'pill pill-operational';
}

function pillLabel(kind) {
  if (kind === 'degraded') return 'Degraded Performance';
  if (kind === 'partial') return 'Partial Outage';
  if (kind === 'major') return 'Major Outage';
  if (kind === 'maintenance') return 'Maintenance';
  return 'Operational';
}

/**
 * @param {object} opts
 * @param {string} opts.displayHost
 * @param {string} [opts.publicAppUrl]
 * @param {string} [opts.helpCenterUrl] — preferred human help link (e.g. marketing site).
 * @param {boolean} opts.r2Configured
 */
function buildPublicStatusPageHtml(opts) {
  const displayHost = escapeHtml(opts.displayHost || 'status');
  const helpHref =
    safeHttpUrl(opts.helpCenterUrl) ||
    safeHttpUrl(opts.publicAppUrl) ||
    'https://thecircleplatform.org';
  const r2Kind = opts.r2Configured ? 'operational' : 'degraded';
  const overallOk = opts.r2Configured;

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

  const banner = overallOk
    ? `<div class="status-banner" role="region" aria-label="Overall status">
      <span class="status-dot" aria-hidden="true"></span>
      <h1>All Systems Operational</h1>
    </div>`
    : `<div class="status-banner status-banner-warn" role="region" aria-label="Overall status">
      <span class="status-dot status-dot-warn" aria-hidden="true"></span>
      <h1>Some systems may be degraded</h1>
    </div>`;

  const rowHtml = rows
    .map(
      ([name, kind]) => `
        <div class="component-row" role="row">
          <span class="component-name">${escapeHtml(name)}</span>
          <span class="${pillClass(kind)}" role="status">${pillLabel(kind)}</span>
        </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <meta name="description" content="Current status of Circle services on ${displayHost}."/>
  <title>Circle Status</title>
  <style>
    :root {
      --bg: #ffffff;
      --surface: #f8fafc;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --link: #2563eb;
      --green: #22c55e;
      --green-bg: #ecfdf5;
      --amber: #d97706;
      --amber-bg: #fffbeb;
      --red: #dc2626;
      --red-bg: #fef2f2;
      --slate: #475569;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      font-size: 15px;
    }
    a { color: var(--link); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .topbar {
      border-bottom: 1px solid var(--border);
      background: var(--bg);
    }
    .topbar-inner {
      max-width: 960px;
      margin: 0 auto;
      padding: 1rem 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      font-weight: 700;
      font-size: 1.25rem;
      color: var(--text);
      letter-spacing: -0.02em;
    }
    .brand-mark {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #a855f7 100%);
      flex-shrink: 0;
    }
    .top-links {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
      font-size: 0.9rem;
    }
    .subscribe {
      font-weight: 600;
      color: var(--link);
    }
    .top-sep { color: var(--border); font-weight: 400; user-select: none; }
    main {
      max-width: 960px;
      margin: 0 auto;
      padding: 2rem 1.25rem 3rem;
    }
    .status-banner {
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 1rem 1.25rem;
      background: var(--green-bg);
      border-color: #bbf7d0;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 2rem;
    }
    .status-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: var(--green);
      flex-shrink: 0;
      box-shadow: 0 0 0 3px rgba(34, 197, 94, 0.25);
    }
    .status-banner h1 {
      margin: 0;
      font-size: 1.35rem;
      font-weight: 700;
    }
    .status-banner-warn {
      background: var(--amber-bg);
      border-color: #fde68a;
    }
    .status-dot-warn {
      background: var(--amber);
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.28);
    }
    h2 {
      font-size: 1.05rem;
      font-weight: 700;
      margin: 2rem 0 0.75rem;
      color: var(--text);
    }
    .about {
      color: var(--muted);
      font-size: 0.95rem;
      margin-bottom: 1.5rem;
    }
    .components {
      border: 1px solid var(--border);
      border-radius: 6px;
      overflow: hidden;
      background: var(--bg);
    }
    .component-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.85rem 1.1rem;
      border-bottom: 1px solid var(--border);
      flex-wrap: wrap;
    }
    .component-row:last-child { border-bottom: none; }
    .component-name { font-weight: 500; }
    .pill {
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 0.28rem 0.55rem;
      border-radius: 4px;
      white-space: nowrap;
    }
    .pill-operational { background: #22c55e; color: #fff; }
    .pill-degraded { background: #f59e0b; color: #fff; }
    .pill-partial { background: #ea580c; color: #fff; }
    .pill-major { background: #dc2626; color: #fff; }
    .pill-maintenance { background: #64748b; color: #fff; }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 1rem 1.5rem;
      margin-top: 1rem;
      font-size: 0.8rem;
      color: var(--muted);
    }
    .legend span { display: inline-flex; align-items: center; gap: 0.35rem; }
    .legend i {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 2px;
    }
    .incidents {
      margin-top: 2.5rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border);
    }
    .incidents h2 { margin-top: 0; }
    .incident-day {
      font-weight: 700;
      font-size: 0.95rem;
      margin: 1.25rem 0 0.35rem;
      color: var(--text);
    }
    .incident-note {
      color: var(--muted);
      font-size: 0.95rem;
    }
    .footer {
      max-width: 960px;
      margin: 0 auto;
      padding: 1.5rem 1.25rem 2.5rem;
      border-top: 1px solid var(--border);
      font-size: 0.8rem;
      color: var(--muted);
      text-align: center;
    }
    .footer-links { margin-top: 0.35rem; }
    .meta {
      margin-top: 2rem;
      padding: 1rem;
      background: var(--surface);
      border-radius: 6px;
      font-size: 0.85rem;
      color: var(--muted);
    }
    .meta code { background: #e2e8f0; padding: 0.12rem 0.35rem; border-radius: 4px; font-size: 0.8rem; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true"></span>
        <span>Circle Status</span>
      </div>
      <nav class="top-links">
        <a class="subscribe" href="${escapeHtml(helpHref)}">Subscribe to updates</a>
        <span class="top-sep" aria-hidden="true">·</span>
        <a class="subscribe" href="${escapeHtml(helpHref)}">Help center</a>
      </nav>
    </div>
  </header>
  <main>
    ${banner}

    <h2>About this site</h2>
    <p class="about">
      If you are seeing an error in Circle but everything here looks normal, try signing out and back in, or visit our
      <a href="${escapeHtml(helpHref)}">help center</a>.
      Machine-readable health: <a href="/health">/health</a>.
    </p>

    <h2>Services</h2>
    <div class="components" role="list">
      ${rowHtml}
    </div>
    <div class="legend" aria-hidden="true">
      <span><i style="background:#22c55e"></i> Operational</span>
      <span><i style="background:#f59e0b"></i> Degraded Performance</span>
      <span><i style="background:#ea580c"></i> Partial Outage</span>
      <span><i style="background:#dc2626"></i> Major Outage</span>
      <span><i style="background:#64748b"></i> Maintenance</span>
    </div>

    <section class="incidents" aria-labelledby="incidents-heading">
      <h2 id="incidents-heading">Past incidents</h2>
      <div class="incident-day">${escapeHtml(longDate)}</div>
      <p class="incident-note">No incidents reported today.</p>
    </section>

    <div class="meta">
      Status page for <strong>${displayHost}</strong>.
      API index: <a href="/circles">/circles</a>
    </div>
  </main>
  <footer class="footer">
    <div>Circle platform service status</div>
    <div class="footer-links"><a href="/health">Health JSON</a> · <a href="${escapeHtml(helpHref)}">Circle</a></div>
  </footer>
</body>
</html>`;
}

module.exports = { buildPublicStatusPageHtml, escapeHtml };
