import type { DiscoverableDmUser } from './circleSpacesApi';

/** Parse profile interests CSV or array into lowercase tokens (aligned with server discover scoring). */
export function profileInterestTokens(raw: string | null | undefined, interestsArray?: string[]): string[] {
  if (interestsArray?.length) {
    return [
      ...new Set(
        interestsArray
          .map((s) => String(s).trim().toLowerCase())
          .filter((s) => s.length >= 2 && s.length <= 72)
      ),
    ];
  }
  const parts = String(raw || '')
    .split(/[,;\n|/]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 2 && s.length <= 72);
  return [...new Set(parts)];
}

function userMatchHaystacks(user: DiscoverableDmUser): string[] {
  const parts: string[] = [];
  if (user.interests?.length) parts.push(user.interests.join(' ').toLowerCase());
  if (user.bio?.trim()) parts.push(user.bio.trim().toLowerCase());
  if (user.profileLanguages?.trim()) parts.push(user.profileLanguages.trim().toLowerCase());
  if (user.translationLang?.trim()) parts.push(user.translationLang.trim().toLowerCase());
  return parts;
}

/** Count overlapping interest tokens between viewer profile and a discover user row. */
export function interestMatchScore(user: DiscoverableDmUser, viewerTokens: string[]): number {
  if (!viewerTokens.length) return 0;
  const hays = userMatchHaystacks(user);
  if (!hays.length) return 0;
  const combined = hays.join('\n');
  let hits = 0;
  for (const tok of viewerTokens) {
    if (tok.length >= 2 && combined.includes(tok)) hits += 1;
  }
  return hits;
}

export function countStrongInterestMatches(users: DiscoverableDmUser[], viewerTokens: string[]): number {
  if (!viewerTokens.length) return 0;
  return users.filter((u) => interestMatchScore(u, viewerTokens) > 0).length;
}

/** Soft AI match: sort by score, never drop rows. */
export function sortUsersByInterestMatch(
  users: DiscoverableDmUser[],
  viewerTokens: string[]
): DiscoverableDmUser[] {
  if (!viewerTokens.length) return users;
  return [...users].sort((a, b) => {
    const sb = interestMatchScore(b, viewerTokens);
    const sa = interestMatchScore(a, viewerTokens);
    if (sb !== sa) return sb - sa;
    return a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' });
  });
}

/** @deprecated Use sortUsersByInterestMatch for soft ranking. */
export function filterUsersWithInterestMatch(
  users: DiscoverableDmUser[],
  viewerTokens: string[],
  requireMatch: boolean
): DiscoverableDmUser[] {
  const sorted = sortUsersByInterestMatch(users, viewerTokens);
  if (!requireMatch || !viewerTokens.length) return sorted;
  return sorted.filter((u) => interestMatchScore(u, viewerTokens) > 0);
}
