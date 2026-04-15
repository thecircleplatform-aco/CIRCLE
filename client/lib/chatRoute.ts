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
 *   /                       — Home/discover page (handled by App)
 */
export function parseChatRoute(pathname: string): ParsedChatRoute | null {
  const path = pathname.replace(/\/$/, '') || '/';
  const reserved = new Set(['login', 'signin', 'signup', 'register']);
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
