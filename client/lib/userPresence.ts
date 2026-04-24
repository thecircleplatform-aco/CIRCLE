import type { ProfileActivity } from './circleSpacesApi';

/** Same window as profile: “online” when last activity is within this many ms. */
export const ONLINE_WINDOW_MS = 5 * 60 * 1000;

export type UserPresence = { online: boolean; label: string | null };

/**
 * Derive “online” / “last seen …” from profile activity (GET /api/users/:id/profile).
 */
export function presenceFromActivity(activity: ProfileActivity | null | undefined, nowMs: number): UserPresence {
  const a = activity;
  if (a && a.lastActiveAt > 0) {
    const online = nowMs - a.lastActiveAt < ONLINE_WINDOW_MS;
    if (online) return { online: true, label: 'online' };
    const d = new Date(a.lastActiveAt);
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return { online: false, label: `last seen ${date} at ${time}` };
  }
  if (a?.activeToday) return { online: false, label: 'last seen today' };
  return { online: false, label: null };
}
