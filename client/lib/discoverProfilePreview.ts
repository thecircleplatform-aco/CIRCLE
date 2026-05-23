import type { DiscoverableDmUser, PublicUserProfile } from './circleSpacesApi';
import { fetchUserPublicProfileApi } from './circleSpacesApi';

const PREFETCH_TTL_MS = 5 * 60 * 1000;
const prefetchCache = new Map<string, { profile: PublicUserProfile; at: number }>();

function cacheKey(sessionUserId: string, targetUserId: string) {
  return `${sessionUserId}:${targetUserId}`;
}

/** Build a full {@link PublicUserProfile} shell from discover list data for instant modal paint. */
export function discoverUserToPublicProfilePreview(
  user: DiscoverableDmUser,
  sessionUserId: string
): PublicUserProfile {
  const interestLine =
    user.interests?.length ? user.interests.join(', ') : null;
  const langLine =
    user.profileLanguages?.trim() ||
    [user.nativeLang, user.learningLang].filter(Boolean).join(', ') ||
    null;

  return {
    peerUserId: user.peerUserId,
    displayName: user.displayName,
    circleId: user.circleId ?? '',
    avatarUrl: user.avatarUrl,
    /** Use portrait as cinematic hero until full profile loads a banner. */
    bannerUrl: user.avatarUrl,
    accentColor: null,
    gender: user.gender ?? 'other',
    bio: user.bio ?? null,
    joinedAt: user.createdAt ?? 0,
    isSelf: user.peerUserId === sessionUserId,
    isFollowing: Boolean(user.isFollowing),
    preferredLanguage: user.translationLang ?? user.nativeLang ?? 'en',
    about: {
      location: user.country ?? null,
      languages: langLine,
      interests: interestLine,
      purpose: null,
      occupation: null,
      relationship: null,
      website: null,
    },
    stats: null,
    circles: [],
    voice: { inRoom: null, hostedRecent: [] },
    activity:
      user.lastActiveAt || user.activeToday
        ? {
            lastActiveAt: Number(user.lastActiveAt ?? 0),
            activeToday: Boolean(user.activeToday),
            weeklyBars: [0, 0, 0, 0, 0, 0, 0],
          }
        : null,
    statusInsights: null,
  };
}

export function prefetchUserPublicProfile(sessionUserId: string, targetUserId: string): void {
  const key = cacheKey(sessionUserId, targetUserId);
  const hit = prefetchCache.get(key);
  if (hit && Date.now() - hit.at < PREFETCH_TTL_MS) return;
  void fetchUserPublicProfileApi(sessionUserId, targetUserId)
    .then((profile) => {
      prefetchCache.set(key, { profile, at: Date.now() });
    })
    .catch(() => {});
}

export function takePrefetchedPublicProfile(
  sessionUserId: string,
  targetUserId: string
): PublicUserProfile | null {
  const key = cacheKey(sessionUserId, targetUserId);
  const hit = prefetchCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at >= PREFETCH_TTL_MS) {
    prefetchCache.delete(key);
    return null;
  }
  return hit.profile;
}

/** Keep a freshly loaded profile hot for instant reopen. */
export function cachePublicProfile(
  sessionUserId: string,
  targetUserId: string,
  profile: PublicUserProfile
): void {
  prefetchCache.set(cacheKey(sessionUserId, targetUserId), { profile, at: Date.now() });
}
