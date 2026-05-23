import type { DiscoverCircle } from '../../lib/circleSpacesApi';
import {
  EXPLORE_ACTIVE_24H_MS,
  EXPLORE_ACTIVE_7D_MS,
  EXPLORE_ACTIVE_30D_MS,
  type ExploreActivityWindow,
} from './exploreActiveWithin24h';

/** Fewer circles than people — use 24h trending when at least this many qualify. */
export const MIN_TRENDING_FOR_24H_WINDOW = 3;

export type TrendingCirclesPick = {
  circles: DiscoverCircle[];
  window: ExploreActivityWindow;
};

/** @deprecated Renamed — use TrendingCirclesPick */
export type ActiveCirclesPick = TrendingCirclesPick;

/** Heat score for ranking circles in a trending window (activity + size + buzz). */
export function circleTrendingScore(circle: DiscoverCircle, now = Date.now()): number {
  const last = circle.lastActivityAt || 0;
  const activityBoost =
    last > 0 ? Math.max(0, 14 - Math.floor((now - last) / 3_600_000)) : 0;
  const memberBoost = Math.min(22, Math.floor(Math.log10(Math.max(1, circle.memberCount + 1)) * 9));
  const unreadBoost = Math.min(8, Number(circle.unreadCount) || 0);
  const memberActivity = circle.isMember ? 3 : 0;
  return activityBoost + memberBoost + unreadBoost + memberActivity;
}

export function isCircleActiveWithinMs(
  circle: DiscoverCircle,
  windowMs: number,
  now = Date.now()
): boolean {
  const at = circle.lastActivityAt;
  return typeof at === 'number' && at > 0 && now - at < windowMs;
}

export function sortCirclesByTrending(a: DiscoverCircle, b: DiscoverCircle, now = Date.now()): number {
  const scoreDiff = circleTrendingScore(b, now) - circleTrendingScore(a, now);
  if (scoreDiff !== 0) return scoreDiff;
  return (b.lastActivityAt || 0) - (a.lastActivityAt || 0);
}

function pickTrendingInWindow(
  circles: DiscoverCircle[],
  windowMs: number,
  limit: number,
  exclude: Set<string>,
  now = Date.now()
): DiscoverCircle[] {
  return circles
    .filter((c) => !exclude.has(c.circleId) && isCircleActiveWithinMs(c, windowMs, now))
    .sort((a, b) => sortCirclesByTrending(a, b, now))
    .slice(0, limit);
}

/** All circles ranked by trending (no activity cutoff) — year / all-time fallback. */
function pickTrendingAll(
  circles: DiscoverCircle[],
  limit: number,
  exclude: Set<string>,
  now = Date.now()
): DiscoverCircle[] {
  return circles
    .filter((c) => !exclude.has(c.circleId))
    .sort((a, b) => sortCirclesByTrending(a, b, now))
    .slice(0, limit);
}

function pickTrendingWithAnyActivity(
  circles: DiscoverCircle[],
  limit: number,
  exclude: Set<string>,
  now = Date.now()
): DiscoverCircle[] {
  return circles
    .filter((c) => !exclude.has(c.circleId) && (c.lastActivityAt || 0) > 0)
    .sort((a, b) => sortCirclesByTrending(a, b, now))
    .slice(0, limit);
}

/**
 * Trending rail: 24h → 7d → 30d → recent activity → **this year** (all circles by score).
 * Never returns an empty list when the pool has any circles.
 */
export function pickTrendingCirclesWithFallback(
  circles: DiscoverCircle[],
  opts?: { excludeIds?: Set<string>; limit?: number; minResults?: number }
): TrendingCirclesPick {
  const exclude = opts?.excludeIds ?? new Set<string>();
  const limit = opts?.limit ?? 16;
  const minResults = opts?.minResults ?? 1;
  const now = Date.now();

  const circles24h = pickTrendingInWindow(circles, EXPLORE_ACTIVE_24H_MS, limit, exclude, now);
  if (circles24h.length >= MIN_TRENDING_FOR_24H_WINDOW) {
    return { circles: circles24h, window: '24h' };
  }

  const circles7d = pickTrendingInWindow(circles, EXPLORE_ACTIVE_7D_MS, limit, exclude, now);
  if (circles7d.length >= minResults) {
    return { circles: circles7d, window: '7d' };
  }

  const circles30d = pickTrendingInWindow(circles, EXPLORE_ACTIVE_30D_MS, limit, exclude, now);
  if (circles30d.length >= minResults) {
    return { circles: circles30d, window: '30d' };
  }

  const recent = pickTrendingWithAnyActivity(circles, limit, exclude, now);
  if (recent.length >= minResults) {
    return { circles: recent, window: 'recent' };
  }

  const year = pickTrendingAll(circles, limit, exclude, now);
  if (year.length >= minResults) {
    return { circles: year, window: 'year' };
  }

  return { circles: year, window: 'year' };
}

/** @deprecated Use pickTrendingCirclesWithFallback */
export const pickActiveCirclesWithFallback = pickTrendingCirclesWithFallback;

export function exploreCircleTrendingWindowCopyKeys(window: ExploreActivityWindow): {
  membersTitle: string;
  windowScope?: string;
  showCountdown: boolean;
  windowBadge?: string;
} {
  switch (window) {
    case '24h':
      return {
        membersTitle: 'explore.circles.trending.title',
        windowScope: 'explore.circles.trending.scope24h',
        showCountdown: true,
      };
    case '7d':
      return {
        membersTitle: 'explore.circles.trending.title',
        windowScope: 'explore.circles.trending.scope7d',
        showCountdown: true,
      };
    case '30d':
      return {
        membersTitle: 'explore.circles.trending.title',
        windowScope: 'explore.circles.trending.scope30d',
        showCountdown: true,
      };
    case 'year':
      return {
        membersTitle: 'explore.circles.trending.title',
        windowScope: 'explore.circles.trending.scopeYear',
        showCountdown: true,
      };
    default:
      return {
        membersTitle: 'explore.circles.trending.title',
        windowScope: 'explore.circles.trending.scopeRecent',
        showCountdown: false,
        windowBadge: 'explore.circles.trending.badgeRecent',
      };
  }
}

/** @deprecated Use exploreCircleTrendingWindowCopyKeys */
export const exploreCircleActivityWindowCopyKeys = exploreCircleTrendingWindowCopyKeys;

export function formatCircleTrendingRibbon(
  circle: DiscoverCircle,
  window: ExploreActivityWindow,
  rank: number,
  labels: { hot: string; trending: string; top: string }
): string {
  if (rank === 0 && (window === '24h' || window === 'year')) return labels.top;
  if (
    window === '24h' &&
    typeof circle.lastActivityAt === 'number' &&
    circle.lastActivityAt > 0 &&
    Date.now() - circle.lastActivityAt < 3_600_000
  ) {
    return labels.hot;
  }
  return labels.trending;
}
