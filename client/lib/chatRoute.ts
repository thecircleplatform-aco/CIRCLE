import { Platform } from 'react-native';

export type ChatMode = 'dm' | 'circle';

export type ParsedChatRoute = {
  mode: ChatMode;
  targetId: string;
};

/**
 * Web URL routes (same ChatScreen for every space):
 *   /:circleId              — community (slug or id, e.g. music, main)
 *   /chat/:userId           — DM (peer user UUID)
 *   /user/:userId, /u/:id   — member profile (handled by App; not a circle slug)
 *   /report/:userId         — report member (handled by App)
 *   /                       — Home/discover page (handled by App)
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

export function parseChatRoute(pathname: string): ParsedChatRoute | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const reserved = new Set(['login', 'signin', 'signup', 'register', 'user', 'u', 'report']);
  let m = path.match(/^\/chat\/([^/]+)$/i);
  if (m) {
    return { mode: 'dm', targetId: decodeURIComponent(m[1]) };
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
