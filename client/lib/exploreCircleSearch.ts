import type { DiscoverCircle } from './circleSpacesApi';

/** Client-side match for Public tab search (title, slug, rules/topics text). */
export function circleMatchesExploreSearch(circle: DiscoverCircle, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const hay = [circle.title, circle.slug, circle.rulesText || ''].join(' ').toLowerCase();
  return q.split(/\s+/).filter(Boolean).every((token) => hay.includes(token));
}
