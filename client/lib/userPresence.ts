import type { ProfileActivity } from './circleSpacesApi';

/** Same window as profile: “online” when last activity is within this many ms. */
export const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export type UserPresence = { online: boolean; label: string | null };

export type PresenceFromActivityOptions = {
  /** Shorter offline label (e.g. time only) for tight headers / small screens. */
  compact?: boolean;
};

/**
 * Derive “online” / “last seen …” from profile activity (GET /api/users/:id/profile).
 */
export function presenceFromActivity(
  activity: ProfileActivity | null | undefined,
  nowMs: number,
  options?: PresenceFromActivityOptions,
): UserPresence {
  const compact = options?.compact === true;
  const a = activity;
  if (a && a.lastActiveAt > 0) {
    const online = nowMs - a.lastActiveAt < ONLINE_WINDOW_MS;
    if (online) return { online: true, label: 'online' };
    const d = new Date(a.lastActiveAt);
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    if (compact) {
      return { online: false, label: time };
    }
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    return { online: false, label: `last seen ${date} at ${time}` };
  }
  if (a?.activeToday) return { online: false, label: compact ? 'today' : 'last seen today' };
  return { online: false, label: null };
}
