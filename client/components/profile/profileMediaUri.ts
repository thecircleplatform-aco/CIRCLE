import { Platform } from 'react-native';

import { circleApiBaseUrl, resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';

/** Physical devices cannot load images at 127.0.0.1 / localhost saved during USB dev. */
function rewriteLoopbackMediaHost(absoluteUrl: string): string {
  if (Platform.OS === 'web') return absoluteUrl;
  try {
    const parsed = new URL(absoluteUrl);
    const loopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '10.0.2.2';
    if (!loopback) return absoluteUrl;
    const api = new URL(circleApiBaseUrl());
    parsed.protocol = api.protocol;
    parsed.hostname = api.hostname;
    parsed.port = api.port;
    return parsed.toString();
  } catch {
    return absoluteUrl;
  }
}

/** Absolute URI for profile cover/avatar (API-relative paths, R2 https, etc.). */
export function profileMediaUri(raw: string | null | undefined): string | null {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return null;
  const absolute = resolveAbsoluteCircleMediaUrl(trimmed) ?? trimmed;
  return rewriteLoopbackMediaHost(absolute);
}

/** Prefer public-profile media, then account-center, then cached session. */
export function pickYouProfileMedia(
  account: { avatarUrl?: string | null; profileBannerUrl?: string | null } | null | undefined,
  publicProfile: { avatarUrl?: string | null; bannerUrl?: string | null } | null | undefined,
  session?: { avatarUrl?: string | null; profileBannerUrl?: string | null } | null
): { avatarUrl: string | null; profileBannerUrl: string | null } {
  const avatarRaw =
    publicProfile?.avatarUrl?.trim() ||
    account?.avatarUrl?.trim() ||
    session?.avatarUrl?.trim() ||
    '';
  const bannerRaw =
    publicProfile?.bannerUrl?.trim() ||
    account?.profileBannerUrl?.trim() ||
    session?.profileBannerUrl?.trim() ||
    '';
  return {
    avatarUrl: profileMediaUri(avatarRaw || null),
    profileBannerUrl: profileMediaUri(bannerRaw || null),
  };
}
