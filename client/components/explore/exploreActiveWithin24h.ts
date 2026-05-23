import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';

export const EXPLORE_ACTIVE_24H_MS = 24 * 60 * 60 * 1000;
export const EXPLORE_ACTIVE_7D_MS = 7 * EXPLORE_ACTIVE_24H_MS;
export const EXPLORE_ACTIVE_30D_MS = 30 * EXPLORE_ACTIVE_24H_MS;
/** Need at least this many people in 24h before we show the “Active now” window; else 7d. */
export const MIN_ACTIVE_NOW_FOR_24H_WINDOW = 10;

export type ExploreActivityWindow = '24h' | '7d' | '30d' | 'year' | 'recent';

export type ActiveMembersPick = {
  members: DiscoverableDmUser[];
  window: ExploreActivityWindow;
};

function activityTimestamp(user: DiscoverableDmUser, now: number): number {
  if (typeof user.lastActiveAt === 'number' && user.lastActiveAt > 0) return user.lastActiveAt;
  if (user.activeToday) return now;
  return 0;
}

export function isUserActiveWithinMs(
  user: DiscoverableDmUser,
  windowMs: number,
  now = Date.now()
): boolean {
  const at = user.lastActiveAt;
  if (typeof at === 'number' && at > 0) return now - at < windowMs;
  if (windowMs <= EXPLORE_ACTIVE_24H_MS) return Boolean(user.activeToday);
  if (windowMs <= EXPLORE_ACTIVE_7D_MS) return Boolean(user.activeToday);
  return false;
}

/** @deprecated Use isUserActiveWithinMs */
export function isUserActiveWithin24h(user: DiscoverableDmUser, now = Date.now()): boolean {
  return isUserActiveWithinMs(user, EXPLORE_ACTIVE_24H_MS, now);
}

export function sortUsersByRecentActivity(a: DiscoverableDmUser, b: DiscoverableDmUser): number {
  const now = Date.now();
  return activityTimestamp(b, now) - activityTimestamp(a, now);
}

export function formatActiveWithinAgo(lastActiveAt: number | undefined, now = Date.now()): string {
  if (!lastActiveAt || lastActiveAt <= 0) return 'Active now';
  const diff = Math.max(0, now - lastActiveAt);
  if (diff < 60_000) return 'Active now';
  if (diff < 3_600_000) {
    const m = Math.floor(diff / 60_000);
    return `Active ${m}m ago`;
  }
  if (diff < EXPLORE_ACTIVE_24H_MS) {
    const h = Math.floor(diff / 3_600_000);
    return `Active ${h}h ago`;
  }
  if (diff < EXPLORE_ACTIVE_7D_MS) {
    const d = Math.floor(diff / EXPLORE_ACTIVE_24H_MS);
    return `Active ${d}d ago`;
  }
  const d = Math.floor(diff / EXPLORE_ACTIVE_24H_MS);
  return `Active ${d}d ago`;
}

function pickInWindow(
  users: DiscoverableDmUser[],
  windowMs: number,
  limit: number,
  exclude: Set<string>
): DiscoverableDmUser[] {
  return users
    .filter((u) => !exclude.has(u.peerUserId) && isUserActiveWithinMs(u, windowMs))
    .sort(sortUsersByRecentActivity)
    .slice(0, limit);
}

function pickRecentlyActive(
  users: DiscoverableDmUser[],
  limit: number,
  exclude: Set<string>
): DiscoverableDmUser[] {
  const now = Date.now();
  return users
    .filter((u) => !exclude.has(u.peerUserId))
    .filter((u) => activityTimestamp(u, now) > 0)
    .sort(sortUsersByRecentActivity)
    .slice(0, limit);
}

/**
 * Use 24h only when ≥ {@link MIN_ACTIVE_NOW_FOR_24H_WINDOW} people qualify; otherwise 7d.
 * Then 30d → recent so the rail is rarely empty.
 */
export function pickActiveMembersWithFallback(
  users: DiscoverableDmUser[],
  opts?: { excludeIds?: Set<string>; limit?: number; minResults?: number }
): ActiveMembersPick {
  const exclude = opts?.excludeIds ?? new Set<string>();
  const limit = opts?.limit ?? 16;
  const minResults = opts?.minResults ?? 1;

  const members24h = pickInWindow(users, EXPLORE_ACTIVE_24H_MS, limit, exclude);
  if (members24h.length >= MIN_ACTIVE_NOW_FOR_24H_WINDOW) {
    return { members: members24h, window: '24h' };
  }

  const members7d = pickInWindow(users, EXPLORE_ACTIVE_7D_MS, limit, exclude);
  if (members7d.length >= minResults) {
    return { members: members7d, window: '7d' };
  }

  const members30d = pickInWindow(users, EXPLORE_ACTIVE_30D_MS, limit, exclude);
  if (members30d.length >= minResults) {
    return { members: members30d, window: '30d' };
  }

  const recent = pickRecentlyActive(users, limit, exclude);
  if (recent.length >= minResults) {
    return { members: recent, window: 'recent' };
  }

  return { members: members7d.length > 0 ? members7d : members24h, window: members7d.length > 0 ? '7d' : '24h' };
}

export function exploreActivityWindowCopyKeys(window: ExploreActivityWindow): {
  windowSub: string;
  membersTitle: string;
  showCountdown: boolean;
  windowBadge?: string;
} {
  switch (window) {
    case '24h':
      return {
        windowSub: 'chats.discover.activeWindow.windowSub24h',
        membersTitle: 'chats.discover.activeWindow.membersTitle24h',
        showCountdown: true,
      };
    case '7d':
      return {
        windowSub: 'chats.discover.activeWindow.windowSub7d',
        membersTitle: 'chats.discover.activeWindow.membersTitle7d',
        showCountdown: true,
      };
    case '30d':
      return {
        windowSub: 'chats.discover.activeWindow.windowSub30d',
        membersTitle: 'chats.discover.activeWindow.membersTitle30d',
        showCountdown: false,
        windowBadge: 'chats.discover.activeWindow.windowBadge30d',
      };
    case 'year':
      return {
        windowSub: 'chats.discover.activeWindow.windowSubRecent',
        membersTitle: 'chats.discover.activeWindow.membersTitleRecent',
        showCountdown: false,
        windowBadge: 'chats.discover.activeWindow.windowBadgeRecent',
      };
    default:
      return {
        windowSub: 'chats.discover.activeWindow.windowSubRecent',
        membersTitle: 'chats.discover.activeWindow.membersTitleRecent',
        showCountdown: false,
        windowBadge: 'chats.discover.activeWindow.windowBadgeRecent',
      };
  }
}

/** @deprecated Use pickActiveMembersWithFallback */
export function pickActiveWithin24hUsers(
  users: DiscoverableDmUser[],
  opts?: { excludeIds?: Set<string>; limit?: number }
): DiscoverableDmUser[] {
  return pickActiveMembersWithFallback(users, opts).members;
}
