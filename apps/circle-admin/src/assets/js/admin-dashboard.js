const SESSION_KEY = 'circle_admin_session_v1';
const API_BASE = 'http://localhost:3004';

function el(id) {
  return document.getElementById(id);
}

function setText(id, value) {
  const node = el(id);
  if (!node) return;
  node.textContent = value ?? '-';
}

function num(value) {
  const n = Number(value || 0);
  return n.toLocaleString();
}

function showStatus(message, kind = 'info') {
  const node = el('adminStatusAlert');
  if (!node) return;
  node.classList.remove('d-none', 'alert-info', 'alert-success', 'alert-warning', 'alert-danger');
  node.classList.add(`alert-${kind}`);
  node.textContent = message;
}

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.userId || !parsed?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

async function api(path, init = {}, session = null) {
  const headers = {
    'Content-Type': 'application/json',
    ...(init.headers || {}),
  };
  if (session?.userId) headers['X-Circle-User-Id'] = session.userId;
  if (session?.accessToken) headers.Authorization = `Bearer ${session.accessToken}`;
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`);
    err.code = data?.error || null;
    throw err;
  }
  return data;
}

function renderTopCreators(items = []) {
  const list = el('topSellingList');
  if (!list) return;
  if (!items.length) {
    list.innerHTML = '<li class="list-group-item text-muted">No creator analytics yet.</li>';
    return;
  }
  list.innerHTML = items
    .slice(0, 5)
    .map(
      (item, idx) => `
      <li class="list-group-item d-flex align-items-center gap-3">
        <div class="icon-shape icon-sm rounded bg-primary-subtle text-primary">
          <i class="ti ti-user-circle"></i>
        </div>
        <div class="flex-grow-1">
          <p class="mb-1">${item.display_name || 'Unknown user'}</p>
          <div class="d-flex align-items-center gap-2 text-muted">
            <small class="fw-semibold">@${item.user_id || 'unknown'}</small>
            <small>•</small>
            <small>${num(item.post_count)} drops</small>
          </div>
        </div>
        <span class="badge bg-primary-subtle text-primary border border-primary">${idx + 1}</span>
      </li>`
    )
    .join('');
}

function renderCircles(items = []) {
  const list = el('lowStockList');
  if (!list) return;
  if (!items.length) {
    list.innerHTML = '<li class="list-group-item text-muted">No circles found.</li>';
    return;
  }
  list.innerHTML = items
    .slice(0, 5)
    .map(
      (circle) => `
      <li class="list-group-item d-flex align-items-center gap-3">
        <div class="icon-shape icon-sm rounded bg-info-subtle text-info">
          <i class="ti ti-users-group"></i>
        </div>
        <div class="flex-grow-1">
          <p class="mb-1">${circle.title || circle.slug}</p>
          <small>Slug: ${circle.slug}</small>
        </div>
        <div class="d-flex flex-column gap-0 align-items-center">
          <span class="fw-semibold text-primary">${num(circle.member_count)}</span>
          <small class="text-muted">Members</small>
        </div>
      </li>`
    )
    .join('');
}

function badgeForState(state) {
  if (state === 'blocked') return 'bg-danger-subtle text-danger';
  if (state === 'review') return 'bg-warning-subtle text-warning';
  return 'bg-success-subtle text-success';
}

function renderModerationQueue(items = []) {
  const list = el('recentSalesList');
  if (!list) return;
  if (!items.length) {
    list.innerHTML = '<li class="list-group-item text-muted">No moderation queue items.</li>';
    return;
  }
  list.innerHTML = items
    .slice(0, 5)
    .map(
      (item) => `
      <li class="list-group-item d-flex align-items-center gap-3">
        <div class="icon-shape icon-sm rounded bg-warning-subtle text-warning">
          <i class="ti ti-shield-exclamation"></i>
        </div>
        <div class="flex-grow-1">
          <p class="mb-1">${item.author_display_name || 'Unknown author'}</p>
          <div class="d-flex align-items-center gap-2 text-muted">
            <small class="fw-semibold">${(item.text || '').slice(0, 48) || 'No preview'}</small>
            <small>•</small>
            <small>${num(item.pending_reports)} reports</small>
          </div>
        </div>
        <span class="badge ${badgeForState(item.moderation_state)}">${item.moderation_state || 'ok'}</span>
      </li>`
    )
    .join('');
}

function bindOverview(counts = {}, funnel = {}) {
  setText('metricUsers', num(counts.users));
  setText('metricPendingReports', num(counts.pendingReports));
  setText('metricEvents24h', num(counts.events24h));
  setText('metricAiQueue', num(counts.aiReviewPending));

  setText('metricUsersTrend', `${num(counts.activeUsersToday)} active today`);
  setText('metricPendingReportsTrend', `${num(counts.pendingReports)} pending now`);
  setText('metricEvents24hTrend', `${num(counts.drops24h)} drops in 24h`);
  setText('metricAiQueueTrend', `${num(funnel.reportsCreated)} reports created`);

  setText('tileSignups', num(funnel.signups));
  setText('tileSessions', num(funnel.activeSessions));
  setText('tileDropsCreated', num(funnel.dropsCreated));
  setText('tileSignupsMeta', `${funnel.window || 'Current window'} signups`);
  setText('tileSessionsMeta', `${funnel.window || 'Current window'} sessions`);
  setText('tileDropsCreatedMeta', `${funnel.window || 'Current window'} drops`);

  setText('overviewFirstTime', num(funnel.signups));
  setText('overviewReturn', num(funnel.activeSessions));
  setText('overviewFirstTimeMeta', `${num(funnel.reportsCreated)} reports`);
  setText('overviewReturnMeta', `${num(funnel.dropsCreated)} drops`);
  setText('overviewSuppliers', num(counts.events24h));
  setText('overviewCustomers', num(counts.users));
  setText('overviewOrders', num(counts.pendingReports));
}

function setAuthMode(mode) {
  const panel = el('adminAuthPanel');
  const logoutBtn = el('adminLogoutBtn');
  const loginBtn = el('adminLoginBtn');
  if (!panel || !logoutBtn || !loginBtn) return;
  panel.classList.remove('d-none');
  if (mode === 'connected') {
    logoutBtn.classList.remove('d-none');
    loginBtn.classList.add('d-none');
  } else {
    logoutBtn.classList.add('d-none');
    loginBtn.classList.remove('d-none');
  }
}

async function loginAndSaveSession() {
  const email = (el('adminEmail')?.value || '').trim();
  const password = el('adminPassword')?.value || '';
  if (!email || !password) {
    showStatus('Enter admin email and password.', 'warning');
    return null;
  }
  const out = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ emailOrCircleId: email, password }),
  });
  if (!out?.userId || !out?.accessToken) {
    throw new Error('Login response missing session data');
  }
  const session = {
    userId: out.userId,
    accessToken: out.accessToken,
    refreshToken: out.refreshToken || null,
    email,
  };
  saveSession(session);
  return session;
}

async function loadDashboard(session) {
  const [meRes, overviewRes, funnelRes, usersRes, circlesRes, queueRes, analyticsRes] = await Promise.all([
    api('/api/admin/me', {}, session),
    api('/api/admin/overview', {}, session),
    api('/api/admin/analytics/funnel', {}, session),
    api('/api/admin/users?limit=20', {}, session),
    api('/api/admin/circles?limit=20', {}, session),
    api('/api/admin/drops/moderation/queue?limit=20', {}, session),
    api('/api/admin/drops/analytics', {}, session),
  ]);

  const me = meRes?.admin || {};
  const subtitle = me?.email
    ? `Connected as ${me.displayName || 'Admin'} (${me.email})`
    : `Connected as ${me.displayName || 'Admin'}`;
  setText('dashboardSubtitle', subtitle);

  bindOverview(overviewRes?.counts || {}, funnelRes?.funnel || {});
  renderTopCreators(analyticsRes?.topCreators || []);
  renderCircles(circlesRes?.circles || []);
  renderModerationQueue(queueRes?.items || []);

  if (Array.isArray(usersRes?.users)) {
    setText('overviewCustomers', num(usersRes.users.length));
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  const loginBtn = el('adminLoginBtn');
  const logoutBtn = el('adminLogoutBtn');

  if (loginBtn) {
    loginBtn.addEventListener('click', async () => {
      try {
        showStatus('Signing in...', 'info');
        const session = await loginAndSaveSession();
        if (!session) return;
        await loadDashboard(session);
        setAuthMode('connected');
        showStatus('Admin dashboard connected.', 'success');
      } catch (error) {
        showStatus(`Login failed: ${error.message || 'Unknown error'}`, 'danger');
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      clearSession();
      setAuthMode('disconnected');
      showStatus('Signed out. Reconnect to load admin data.', 'warning');
    });
  }

  const session = getSession();
  if (!session) {
    setAuthMode('disconnected');
    showStatus('Sign in with a superadmin/admin account to load live admin metrics.', 'info');
    return;
  }

  try {
    await loadDashboard(session);
    setAuthMode('connected');
    showStatus('Admin data loaded from /api/admin.', 'success');
  } catch (error) {
    setAuthMode('disconnected');
    showStatus(`Session expired or unauthorized: ${error.message || 'Unknown error'}`, 'warning');
  }
});
