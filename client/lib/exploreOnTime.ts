import type { CircleLiveSnapshot } from '../contexts/CircleLiveContext';
import type { DiscoverCircle, LiveVoiceRoom } from './circleSpacesApi';

/** Recent chat activity window for "on time" circles (30 minutes). */
export const ON_TIME_ACTIVITY_MS = 30 * 60 * 1000;

export function isUserOnTime(user: { activeToday?: boolean }): boolean {
  return Boolean(user.activeToday);
}

export function isCircleOnTime(
  circle: DiscoverCircle,
  live: CircleLiveSnapshot | null | undefined,
  liveRoomCircleIds: Set<string>,
  now = Date.now()
): boolean {
  if (liveRoomCircleIds.has(circle.circleId)) return true;
  if (live && (live.previewViewers ?? 0) > 0) return true;
  const last = Number(circle.lastActivityAt || 0);
  if (last > 0 && now - last < ON_TIME_ACTIVITY_MS) return true;
  return false;
}

export function mergeLiveRooms(voice: LiveVoiceRoom[], video: LiveVoiceRoom[]): LiveVoiceRoom[] {
  const seen = new Set<string>();
  const out: LiveVoiceRoom[] = [];
  for (const room of [...voice, ...video]) {
    if (!room.roomId || seen.has(room.roomId)) continue;
    seen.add(room.roomId);
    out.push(room);
  }
  return out.sort((a, b) => Number(b.startedAt || 0) - Number(a.startedAt || 0));
}

export function liveRoomCircleIdSet(rooms: LiveVoiceRoom[]): Set<string> {
  const ids = new Set<string>();
  for (const r of rooms) {
    if (r.circleId) ids.add(r.circleId);
  }
  return ids;
}
