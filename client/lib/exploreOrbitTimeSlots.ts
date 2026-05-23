import type { DiscoverableDmUser } from './circleSpacesApi';

export const ORBIT_NODE_COUNT = 5;
/** Wall-clock bucket length — orbit lineup shifts on this cadence. */
export const ORBIT_SLOT_MS = 5 * 60 * 1000;
/** While the modal is open, cycle to the next lineup on this interval. */
export const ORBIT_LIVE_ROTATE_MS = 45 * 1000;

export function orbitTimeSlot(now = Date.now()): number {
  return Math.floor(now / ORBIT_SLOT_MS);
}

type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

function dayPart(hour: number): DayPart {
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 24) return 'evening';
  return 'night';
}

function hashPeer(peerUserId: string, salt: number): number {
  let h = salt * 2654435761;
  for (let i = 0; i < peerUserId.length; i += 1) {
    h = (h ^ peerUserId.charCodeAt(i)) * 16777619;
  }
  return h >>> 0;
}

function timeOfDayBoost(user: DiscoverableDmUser, part: DayPart, now: number): number {
  let score = 0;
  if (part === 'evening' || part === 'night') {
    if (user.activeToday) score += 22;
  }
  if (part === 'morning' && user.lastActiveAt) {
    const hoursAgo = (now - user.lastActiveAt) / 36e5;
    if (hoursAgo < 14) score += 16;
  }
  if (part === 'afternoon') {
    score += Math.min(14, (user.interests?.length || 0) * 3);
  }
  if (user.translationLang) score += 3;
  return score;
}

/**
 * Deterministic orbit lineup from pool + clock slot + optional live rotation offset.
 */
export function pickOrbitNodesForTime(
  pool: DiscoverableDmUser[],
  count = ORBIT_NODE_COUNT,
  now = Date.now(),
  liveOffset = 0
): DiscoverableDmUser[] {
  if (!pool.length) return [];
  const slot = orbitTimeSlot(now) + liveOffset;
  const hour = new Date(now).getHours();
  const part = dayPart(hour);

  const ranked = [...pool].sort((a, b) => {
    const aScore = timeOfDayBoost(a, part, now) + (hashPeer(a.peerUserId, slot) % 11);
    const bScore = timeOfDayBoost(b, part, now) + (hashPeer(b.peerUserId, slot) % 11);
    return bScore - aScore;
  });

  if (ranked.length <= count) return ranked.slice(0, count);

  const window = ranked.length - count + 1;
  const start = (slot * 2 + liveOffset * 3) % window;
  return ranked.slice(start, start + count);
}

export function orbitTimeLabel(isUiZh: boolean, now = Date.now()): string {
  const hour = new Date(now).getHours();
  const part = dayPart(hour);
  if (isUiZh) {
    if (part === 'morning') return '清晨推荐';
    if (part === 'afternoon') return '午后推荐';
    if (part === 'evening') return '今夜推荐';
    return '深夜推荐';
  }
  if (part === 'morning') return 'Morning matches';
  if (part === 'afternoon') return 'Afternoon matches';
  if (part === 'evening') return 'Tonight’s matches';
  return 'Late-night matches';
}

export function msUntilNextOrbitSlot(now = Date.now()): number {
  return ORBIT_SLOT_MS - (now % ORBIT_SLOT_MS);
}
