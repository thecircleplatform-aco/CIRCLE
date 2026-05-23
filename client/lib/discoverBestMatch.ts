import type { DiscoverableDmUser } from './circleSpacesApi';
import { resolveDiscoverUserLangs } from './discoverUserLangs';
import { interestMatchScore } from './exploreInterestMatch';

const ACTIVE_NOW_MS = 15 * 60 * 1000;

function isPeerActiveNow(user: DiscoverableDmUser, now = Date.now()): boolean {
  const last = Number(user.lastActiveAt || 0);
  if (last > 0 && now - last < ACTIVE_NOW_MS) return true;
  return false;
}

export const DISCOVER_BEST_MATCH_RAIL_MAX = 12;

export type DiscoverBestMatchContext = {
  viewerInterestTokens: string[];
  viewerPreferredLang: string | null;
  viewerGender: string | null;
};

/** Higher = better fit for the signed-in viewer. */
export function discoverBestMatchScore(user: DiscoverableDmUser, ctx: DiscoverBestMatchContext): number {
  let score = 0;

  const interestHits = interestMatchScore(user, ctx.viewerInterestTokens);
  score += interestHits * 14;

  const viewerLang = ctx.viewerPreferredLang?.trim().toLowerCase().slice(0, 12) || '';
  if (viewerLang) {
    const { native, learning } = resolveDiscoverUserLangs(user);
    const langs = [
      native,
      learning,
      user.translationLang?.trim().toLowerCase().slice(0, 12) || null,
      user.nativeLang?.trim().toLowerCase().slice(0, 12) || null,
      user.learningLang?.trim().toLowerCase().slice(0, 12) || null,
    ].filter(Boolean);
    if (langs.some((l) => l === viewerLang)) score += 10;
  }

  const viewerGender = ctx.viewerGender?.trim().toLowerCase() || '';
  const peerGender = String(user.gender || '')
    .trim()
    .toLowerCase();
  if (viewerGender && peerGender && viewerGender === peerGender) score += 3;

  if (user.activeToday) score += 4;
  if (isPeerActiveNow(user)) score += 3;
  if (user.avatarUrl?.trim()) score += 2;
  if (user.circleId?.trim()) score += 1;
  if (user.isFollowing) score += 1;

  return score;
}

/** Top picks for the horizontal rail — ranked for the current viewer. */
export function pickDiscoverBestMatchUsers(
  users: DiscoverableDmUser[],
  ctx: DiscoverBestMatchContext,
  max = DISCOVER_BEST_MATCH_RAIL_MAX
): DiscoverableDmUser[] {
  if (!users.length) return [];
  return [...users]
    .sort((a, b) => {
      const delta = discoverBestMatchScore(b, ctx) - discoverBestMatchScore(a, ctx);
      if (delta !== 0) return delta;
      const activeDelta = Number(Boolean(b.activeToday)) - Number(Boolean(a.activeToday));
      if (activeDelta !== 0) return activeDelta;
      return a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' });
    })
    .slice(0, max);
}
