import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { shellPathForTab } from './chatRoute';

/** Where users land when they open a shared invite in the browser. */
export function circleWebAppOriginForInvites(): string {
  const explicit = process.env.EXPO_PUBLIC_CIRCLE_WEB_APP_ORIGIN?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return window.location.origin.replace(/\/+$/, '');
  }
  const fromExtra = Constants.expoConfig?.extra?.circleWebAppOrigin as string | undefined;
  if (fromExtra?.trim()) return fromExtra.trim().replace(/\/+$/, '');
  return 'https://status.thecircleplatform.org';
}

/**
 * Deep-link into the Rooms tab; opening this URL joins the SFU session (`voiceJoin`) and/or
 * resolves a live circle room (`voiceCircle` fallback).
 */
export function buildVoiceRoomInviteUrl(meetingId: string, circleId?: string | null): string {
  const origin = circleWebAppOriginForInvites();
  const path = shellPathForTab('rooms');
  const u = new URL(path, origin.endsWith('/') ? origin : `${origin}/`);
  u.searchParams.set('voiceJoin', meetingId);
  if (circleId) u.searchParams.set('voiceCircle', circleId);
  return u.toString();
}
