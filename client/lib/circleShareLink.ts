import { Platform } from 'react-native';
import { chatPathForRoute, profilePathForUserId } from './chatRoute';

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
