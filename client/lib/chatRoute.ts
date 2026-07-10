import { Platform } from 'react-native';
import type { NavTabId } from '../hooks/useNavigationStore';

export type ChatMode = 'dm' | 'circle' | 'group' | 'ai' | 'privateCircle';

/** Bottom-nav shell routes (must stay out of `parseChatRoute` single-segment circle slugs). */
const SHELL_TAB_SEGMENTS = new Set<string>(['drops', 'explore', 'chats', 'mart', 'you']);

export type ParsedChatRoute = {
  mode: ChatMode;
  targetId: string;
};

export type ParsedMessageThreadRoute = ParsedChatRoute & {
  messageId: string;
};

export const DROPS_NEW_PATH = '/drops/new';
export const SAVED_DROPS_PATH = '/saveddrops';

/** Full-screen AI Support chat (handled by App.js, not the tab shell). */
export const AI_SUPPORT_PATH = '/ai-support';
export const AI_SUPPORT_SESSION_ID = 'circle-ai-support';

/** In-app admin dashboard (`/admin`, `/admin/web/team`, …). */
export const ADMIN_WEB_PATH_PREFIX = '/admin';

export function isAdminWebPath(pathname: string): boolean {
  const path = String(pathname || '/')
    .replace(/\/+$/, '')
    .toLowerCase();
  return path === '/admin' || path.startsWith('/admin/');
}

/** Circles Explore hub (web); maps to the `explore` tab + full-screen hub UI. */
export const MART_PATH = '/mart';

export function martListingPath(listingId: string): string {
  return `/mart/listing/${encodeURIComponent(listingId)}`;
}

export function parseMartListingRoute(pathname: string): string | null {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/';
  const m = path.match(/^\/mart\/listing\/([^/]+)$/i);
  return m ? decodeURIComponent(m[1]) : null;
}

export function isMartExplorePath(pathname: string): boolean {
  const raw = String(pathname || '/').trim();
  const path = raw.replace(/\/+$/, '') || '/';
  const lower = path.toLowerCase();
  if (lower === '/mart') return true;
  return lower.startsWith('/mart/');
}

export function isAiSupportShellPath(pathname: string): boolean {
  const path = String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  return path === AI_SUPPORT_PATH;
}

/** Chats tab list views (web shell). */
export const CHATS_LIST_PATH_CIRCLES = '/chats/circles';
export const CHATS_LIST_PATH_PEOPLE = '/chats/people';
export const CHATS_LIST_PATH_PERSONAL = '/chats/personal';

export type ChatsListSegment = 'circles' | 'people' | 'private';

/** WebView2 / static export often loads `/index.html` — must not parse as a circle slug. */
export function normalizeWebLocationPath(pathname: string): string {
  const raw = String(pathname || '/').trim() || '/';
  const lower = raw.toLowerCase();
  if (lower === '/index.html') return '/';
  if (lower.endsWith('/index.html')) {
    const base = raw.slice(0, -'/index.html'.length);
    return base || '/';
  }
  return raw;
}

export function chatsListPath(segment: ChatsListSegment): string {
  if (segment === 'private') return CHATS_LIST_PATH_PERSONAL;
  if (segment === 'people') return CHATS_LIST_PATH_PEOPLE;
  return CHATS_LIST_PATH_CIRCLES;
}

/**
 * Maps `/chats`, `/chats/circles`, `/chats/personal` to the Chats list segment.
 * Returns null for other paths (including unknown `/chats/...` subpaths).
 */
export function parseChatsListPath(pathname: string): ChatsListSegment | null {
  const path = (pathname || '').replace(/\/$/, '') || '/';
  if (path === CHATS_LIST_PATH_PERSONAL) return 'private';
  if (path === CHATS_LIST_PATH_PEOPLE) return 'people';
  if (path === CHATS_LIST_PATH_CIRCLES || path === '/chats') return 'circles';
  return null;
}

export function isDropsNewPath(pathname: string): boolean {
  const path = String(pathname || '').replace(/\/$/, '').toLowerCase() || '/';
  return path === DROPS_NEW_PATH;
}

/**
 * Web URL routes (same ChatScreen for every space):
 *   /circle/:slug         — dedicated hub / marketing page for a public circle
 *   /:circleId             — community chat (slug or id, e.g. music, main)
 *   /chat/:userId           — DM (peer user UUID)
 *   /user/:userId, /u/:id   — member profile (handled by App; not a circle slug)
 *   /report/:userId         — report member (handled by App)
 *   /drops /explore /mart /chats/circles /chats/personal /rooms /you — main shell tabs (handled by App)
 *   /                       — Home shell (handled by App; may normalize to a tab path on web)
 *   /ai-support             — Full-screen Circle AI Support (handled by App; no tab bar)
 */
export function parseProfileUserRoute(pathname: string): string | null {
  const path = pathname.replace(/\/$/, '') || '/';
  let m = path.match(/^\/(?:user|u)\/([^/]+)$/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]).trim();
  return id.length > 0 ? id : null;
}

export function parseReportUserRoute(pathname: string): string | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const m = path.match(/^\/report\/([^/]+)$/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]).trim();
  return id.length > 0 ? id : null;
}

export function profilePathForUserId(userId: string): string {
  return `/user/${encodeURIComponent(userId)}`;
}

export function reportPathForUserId(userId: string): string {
  return `/report/${encodeURIComponent(userId)}`;
}

/** Web route for profile QR / share link page. */
export function profileSharePathForUserId(userId: string): string {
  return `${profilePathForUserId(userId)}/share`;
}

export function parseProfileShareRoute(pathname: string): string | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const m = path.match(/^\/(?:user|u)\/([^/]+)\/share$/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]).trim();
  return id.length > 0 ? id : null;
}

export function shellPathForTab(tab: NavTabId): string {
  if (tab === 'chats') return CHATS_LIST_PATH_CIRCLES;
  /** Web Rooms tab deep-links to voice discovery (`RoomsScreen` syncs `/rooms/video` etc.). */
  if (tab === 'rooms') return '/rooms/voice';
  return `/${tab}`;
}

/** `/chats`, `/you`, … or null if `pathname` is not a shell tab. */
export function parseShellTabPath(pathname: string): NavTabId | null {
  const path = pathname.replace(/\/$/, '') || '/';
  if (parseChatsListPath(path) != null) return 'chats';
  if (isDropsNewPath(path)) return 'drops';
  if (path === SAVED_DROPS_PATH) return 'you';
  if (path === '/' || path === '') return null;
  if (isMartExplorePath(path)) return 'mart';
  const m = path.match(/^\/([^/]+)$/);
  if (!m) return null;
  const seg = decodeURIComponent(m[1]).toLowerCase();
  if (!SHELL_TAB_SEGMENTS.has(seg)) return null;
  return seg as NavTabId;
}

/** `/you/...` still belongs to the `you` shell tab (same for other tabs). */
export function parseShellTabFromAnyPath(pathname: string): NavTabId | null {
  const path = pathname.replace(/\/$/, '') || '/';
  if (isDropsNewPath(path)) return 'drops';
  if (path === SAVED_DROPS_PATH) return 'you';
  if (path === '/' || path === '') return null;
  if (isMartExplorePath(path)) return 'mart';
  const m = path.match(/^\/([^/]+)(?:\/.*)?$/);
  if (!m) return null;
  const seg = decodeURIComponent(m[1]).toLowerCase();
  if (!SHELL_TAB_SEGMENTS.has(seg)) return null;
  return seg as NavTabId;
}

export function parseChatRoute(pathname: string): ParsedChatRoute | null {
  const path = normalizeWebLocationPath(pathname).replace(/\/$/, '') || '/';
  const reserved = new Set([
    'login',
    'signin',
    'signup',
    'register',
    'user',
    'u',
    'report',
    'drops',
    'explore',
    'chats',
    'rooms',
    'you',
    'saveddrops',
    'group',
    'ai-chat',
    'ai-support',
    'circle',
    'mart',
    'admin',
    'private-circle',
    'index.html',
  ]);
  /** `/chats/circles` etc. are shell list routes, not circle slugs. */
  if (parseChatsListPath(path) != null) return null;
  let m = path.match(/^\/ai-chat\/([^/]+)$/i);
  if (m) {
    const id = decodeURIComponent(m[1]).trim();
    return id.length > 0 ? { mode: 'ai', targetId: id } : null;
  }
  m = path.match(/^\/chat\/([^/]+)$/i);
  if (m) {
    return { mode: 'dm', targetId: decodeURIComponent(m[1]) };
  }
  m = path.match(/^\/group\/([^/]+)$/i);
  if (m) {
    return { mode: 'group', targetId: decodeURIComponent(m[1]) };
  }
  m = path.match(/^\/([^/]+)$/);
  if (m) {
    const seg = decodeURIComponent(m[1]);
    const lower = seg.toLowerCase();
    if (lower !== 'chat' && !reserved.has(lower)) {
      return { mode: 'circle', targetId: seg };
    }
  }
  return null;
}

/** Public circle hub route (not the in-chat view). */
export function circleHubPath(slug: string): string {
  const raw = String(slug || '').trim();
  return `/circle/${encodeURIComponent(raw || 'main')}`;
}

/** Private Circle community hub (mini-group space). */
export function privateCircleHubPath(privateCircleId: string): string {
  return `/private-circle/${encodeURIComponent(privateCircleId)}`;
}

export function parsePrivateCircleHubRoute(pathname: string): string | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const m = path.match(/^\/private-circle\/([^/]+)$/i);
  if (!m) return null;
  const id = decodeURIComponent(m[1]).trim();
  return id.length > 0 ? id : null;
}

export function parseCircleHubRoute(pathname: string): string | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const m = path.match(/^\/circle\/([^/]+)$/i);
  if (!m) return null;
  const slug = decodeURIComponent(m[1]).trim();
  return slug.length > 0 ? slug : null;
}

export function chatPathForRoute(route: ParsedChatRoute): string {
  if (route.mode === 'ai') {
    return `/ai-chat/${encodeURIComponent(route.targetId)}`;
  }
  if (route.mode === 'privateCircle') {
    return privateCircleHubPath(route.targetId);
  }
  if (route.mode === 'circle') {
    return `/${encodeURIComponent(route.targetId)}`;
  }
  if (route.mode === 'group') {
    return `/group/${encodeURIComponent(route.targetId)}`;
  }
  return `/chat/${encodeURIComponent(route.targetId)}`;
}

/** `AppShell` / list rows pass `dm:`, `group:`, or raw circle id/slug. */
export function parseOpenCircleId(id: string): ParsedChatRoute | null {
  const raw = String(id || '').trim();
  if (!raw || raw.startsWith('private-circle:') || raw.startsWith('mini:')) return null;
  if (raw.startsWith('dm:')) return { mode: 'dm', targetId: raw.slice(3) };
  if (raw.startsWith('group:')) return { mode: 'group', targetId: raw.slice(6) };
  return { mode: 'circle', targetId: raw };
}

const THREAD_ROUTE_RESERVED = new Set([
  'login',
  'signin',
  'signup',
  'register',
  'user',
  'u',
  'report',
  'drops',
  'explore',
  'chats',
  'rooms',
  'you',
  'saveddrops',
  'group',
  'ai-chat',
  'ai-support',
  'circle',
  'mart',
  'admin',
  'private-circle',
  'chat',
]);

/** `/aco/thread/:messageId`, `/chat/:userId/thread/:messageId`, etc. */
export function parseMessageThreadRoute(pathname: string): ParsedMessageThreadRoute | null {
  const path = pathname.replace(/\/$/, '') || '/';
  let m = path.match(/^\/chat\/([^/]+)\/thread\/([^/]+)$/i);
  if (m) {
    const targetId = decodeURIComponent(m[1]).trim();
    const messageId = decodeURIComponent(m[2]).trim();
    if (!targetId || !messageId) return null;
    return { mode: 'dm', targetId, messageId };
  }
  m = path.match(/^\/group\/([^/]+)\/thread\/([^/]+)$/i);
  if (m) {
    const targetId = decodeURIComponent(m[1]).trim();
    const messageId = decodeURIComponent(m[2]).trim();
    if (!targetId || !messageId) return null;
    return { mode: 'group', targetId, messageId };
  }
  m = path.match(/^\/([^/]+)\/thread\/([^/]+)$/i);
  if (m) {
    const seg = decodeURIComponent(m[1]).trim();
    const messageId = decodeURIComponent(m[2]).trim();
    const lower = seg.toLowerCase();
    if (!seg || !messageId || THREAD_ROUTE_RESERVED.has(lower)) return null;
    if (parseChatsListPath(path) != null) return null;
    return { mode: 'circle', targetId: seg, messageId };
  }
  return null;
}

export function messageThreadPath(route: ParsedChatRoute, messageId: string): string {
  const mid = encodeURIComponent(messageId);
  if (route.mode === 'dm') {
    return `/chat/${encodeURIComponent(route.targetId)}/thread/${mid}`;
  }
  if (route.mode === 'group') {
    return `/group/${encodeURIComponent(route.targetId)}/thread/${mid}`;
  }
  return `/${encodeURIComponent(route.targetId)}/thread/${mid}`;
}

/** Read initial route on web; native always uses defaults until navigation is wired. */
export function readInitialChatRoute(): ParsedChatRoute {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const parsed = parseChatRoute(normalizeWebLocationPath(window.location.pathname));
    if (parsed) return parsed;
  }
  return { mode: 'circle', targetId: 'main' };
}
