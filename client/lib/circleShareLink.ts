import { Platform } from 'react-native';
import { chatPathForRoute, circleHubPath, profilePathForUserId } from './chatRoute';

const PUBLIC_CIRCLE_WEB_ORIGIN = 'https://thecircleplatform.org';

/** @handle.circle label for in-app certificate UI. */
export function publicCircleHandleLabel(slug: string): string {
  const raw = String(slug || '').trim() || 'main';
  return `@${raw}.circle`;
}

/** Shareable public URL (production origin — not localhost). */
export function publicCircleHubShareLink(slug: string): string {
  const path = circleHubPath(String(slug || '').trim() || 'main');
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    const host = String(window.location.hostname || '').toLowerCase();
    if (host && host !== 'localhost' && host !== '127.0.0.1' && host !== 'circle.local') {
      return `${window.location.origin}${path}`;
    }
  }
  return `${PUBLIC_CIRCLE_WEB_ORIGIN}${path}`;
}

/** Public hub page for a Circle (shareable landing). */
export function publicCircleHubLink(slug: string): string {
  const raw = String(slug || '').trim() || 'main';
  const path = circleHubPath(raw);
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return publicCircleHubShareLink(raw);
}

/** Web URL or `circle:` deep link for opening this community in the app. */
export function circleInviteLink(slugOrId: string): string {
  const raw = String(slugOrId || '').trim() || 'main';
  const path = chatPathForRoute({ mode: 'circle', targetId: raw });
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return `circle:${path}`;
}

/** Full URL (web) or `circle:` deep link to open a member’s public profile. */
export function userProfileShareLink(userId: string): string {
  const path = profilePathForUserId(String(userId || '').trim());
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return `circle:${path}`;
}
