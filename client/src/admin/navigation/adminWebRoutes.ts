export type AdminRouteState = {
  tab: string;
  circleId: string | null;
  usersSection: string;
  userId: string | null;
  webSection: string;
  webPostSlug: string | null;
};

const ADMIN_TABS = new Set(['dashboard', 'studio', 'reports', 'users', 'content', 'mart', 'circles', 'web', 'audit', 'operations', 'workstation']);
const ADMIN_WEB_STATIC = new Set([
  'hub',
  'release',
  'web',
  'ios',
  'android',
  'windows',
  'macos',
  'apk',
  'pricing',
  'faq',
  'team',
  'agents',
]);
const ADMIN_USERS_STATIC = new Set([
  'dashboard',
  'create',
  'directory',
  'banned',
  'paid',
  'free',
  'flagged',
  'help',
]);

export function parseAdminRoute(pathname: string): AdminRouteState {
  const base: AdminRouteState = {
    tab: 'dashboard',
    circleId: null,
    usersSection: 'dashboard',
    userId: null,
    webSection: 'hub',
    webPostSlug: null,
  };
  if (typeof pathname !== 'string') return base;
  const p = pathname.replace(/\/+$/, '').toLowerCase();
  if (p === '/admin') return base;
  if (!p.startsWith('/admin/')) return base;
  const segs = p.slice('/admin/'.length).split('/').filter(Boolean);
  const tab = ADMIN_TABS.has(segs[0]) ? segs[0] : 'dashboard';
  const circleId = tab === 'circles' && segs[1] ? decodeURIComponent(segs[1]) : null;
  let usersSection = 'dashboard';
  let userId: string | null = null;
  if (tab === 'users') {
    const s = segs[1] || 'dashboard';
    if (ADMIN_USERS_STATIC.has(s)) {
      usersSection = s;
      userId = null;
    } else {
      usersSection = 'user';
      userId = decodeURIComponent(segs[1]);
    }
  }
  let webSection = 'hub';
  let webPostSlug: string | null = null;
  if (tab === 'web') {
    const w1 = segs[1];
    if (!w1) {
      webSection = 'hub';
    } else if (w1 === 'posts') {
      const w2 = segs[2];
      if (w2 === 'new') {
        webSection = 'postNew';
      } else if (w2) {
        webSection = 'postEdit';
        webPostSlug = decodeURIComponent(w2);
      } else {
        webSection = 'posts';
      }
    } else if (ADMIN_WEB_STATIC.has(w1)) {
      webSection = w1;
    } else {
      webSection = 'hub';
    }
  }
  return { tab, circleId, usersSection, userId, webSection, webPostSlug };
}

export function adminPathForTab(
  tab: string,
  circleId: string | null = null,
  usersSection = 'dashboard',
  userId: string | null = null,
  webSection = 'hub',
  webPostSlug: string | null = null
): string {
  const safe = ADMIN_TABS.has(String(tab || '').toLowerCase()) ? String(tab).toLowerCase() : 'dashboard';
  if (safe === 'circles' && circleId) return `/admin/circles/${encodeURIComponent(String(circleId))}`;
  if (safe === 'users') {
    if (usersSection === 'user' && userId) return `/admin/users/${encodeURIComponent(String(userId))}`;
    if (usersSection === 'create') return '/admin/users/create';
    if (usersSection === 'directory') return '/admin/users/directory';
    if (usersSection === 'banned') return '/admin/users/banned';
    if (usersSection === 'paid') return '/admin/users/paid';
    if (usersSection === 'free') return '/admin/users/free';
    if (usersSection === 'flagged') return '/admin/users/flagged';
    if (usersSection === 'help') return '/admin/users/help';
    return '/admin/users/dashboard';
  }
  if (safe === 'web') {
    const ws = String(webSection || 'hub').toLowerCase();
    if (ws === 'postnew') return '/admin/web/posts/new';
    if (ws === 'postedit' && webPostSlug) return `/admin/web/posts/${encodeURIComponent(String(webPostSlug))}`;
    if (ws === 'posts') return '/admin/web/posts';
    if (ADMIN_WEB_STATIC.has(ws)) return `/admin/web/${ws}`;
    return '/admin/web/hub';
  }
  return `/admin/${safe}`;
}

export function pushAdminWebPath(pathname: string) {
  if (typeof window === 'undefined' || window.location.pathname === pathname) return;
  window.history.pushState({}, '', pathname);
}
