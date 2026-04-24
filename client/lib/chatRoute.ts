import { Platform } from 'react-native';
import type { NavTabId } from '../hooks/useNavigationStore';

export type ChatMode = 'dm' | 'circle' | 'group';

/** Bottom-nav shell routes (must stay out of `parseChatRoute` single-segment circle slugs). */
const SHELL_TAB_SEGMENTS = new Set<string>(['drops', 'explore', 'chats', 'rooms', 'you']);

export type ParsedChatRoute = {
  mode: ChatMode;
  targetId: string;
};

export const DROPS_NEW_PATH = '/drops/new';
export const SAVED_DROPS_PATH = '/saveddrops';

/** Chats tab list views (web shell). */
export const CHATS_LIST_PATH_CIRCLES = '/chats/circles';
export const CHATS_LIST_PATH_PERSONAL = '/chats/personal';

export type ChatsListSegment = 'circles' | 'private';

export function chatsListPath(segment: ChatsListSegment): string {
  return segment === 'private' ? CHATS_LIST_PATH_PERSONAL : CHATS_LIST_PATH_CIRCLES;
}

/**
 * Maps `/chats`, `/chats/circles`, `/chats/personal` to the Chats list segment.
 * Returns null for other paths (including unknown `/chats/...` subpaths).
 */
export function parseChatsListPath(pathname: string): ChatsListSegment | null {
  const path = (pathname || '').replace(/\/$/, '') || '/';
  if (path === CHATS_LIST_PATH_PERSONAL) return 'private';
  if (path === CHATS_LIST_PATH_CIRCLES || path === '/chats') return 'circles';
  return null;
}

export function isDropsNewPath(pathname: string): boolean {
  const path = String(pathname || '').replace(/\/$/, '').toLowerCase() || '/';
  return path === DROPS_NEW_PATH;
}

/**
 * Web URL routes (same ChatScreen for every space):
 *   /:circleId              — community (slug or id, e.g. music, main)
 *   /chat/:userId           — DM (peer user UUID)
 *   /user/:userId, /u/:id   — member profile (handled by App; not a circle slug)
 *   /report/:userId         — report member (handled by App)
 *   /drops /explore /chats/circles /chats/personal /rooms /you — main shell tabs (handled by App)
 *   /                       — Home shell (handled by App; may normalize to a tab path on web)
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
  return `/${tab}`;
}

/** `/chats`, `/you`, … or null if `pathname` is not a shell tab. */
export function parseShellTabPath(pathname: string): NavTabId | null {
  const path = pathname.replace(/\/$/, '') || '/';
  if (parseChatsListPath(path) != null) return 'chats';
  if (isDropsNewPath(path)) return 'drops';
  if (path === SAVED_DROPS_PATH) return 'you';
  if (path === '/' || path === '') return null;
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
  const m = path.match(/^\/([^/]+)(?:\/.*)?$/);
  if (!m) return null;
  const seg = decodeURIComponent(m[1]).toLowerCase();
  if (!SHELL_TAB_SEGMENTS.has(seg)) return null;
  return seg as NavTabId;
}

export function parseChatRoute(pathname: string): ParsedChatRoute | null {
  const path = pathname.replace(/\/$/, '') || '/';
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
  ]);
  /** `/chats/circles` etc. are shell list routes, not circle slugs. */
  if (parseChatsListPath(path) != null) return null;
  let m = path.match(/^\/chat\/([^/]+)$/i);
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

export function chatPathForRoute(route: ParsedChatRoute): string {
  if (route.mode === 'circle') {
    return `/${encodeURIComponent(route.targetId)}`;
  }
  if (route.mode === 'group') {
    return `/group/${encodeURIComponent(route.targetId)}`;
  }
  return `/chat/${encodeURIComponent(route.targetId)}`;
}

/** Read initial route on web; native always uses defaults until navigation is wired. */
export function readInitialChatRoute(): ParsedChatRoute {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const parsed = parseChatRoute(window.location.pathname);
    if (parsed) return parsed;
  }
  return { mode: 'circle', targetId: 'main' };
}
