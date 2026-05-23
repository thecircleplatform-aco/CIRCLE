/** Human-readable countdown for timed side discussions (e.g. "2h 14m left"). */
export function formatDiscussionTimeLeft(endsAt: number, now = Date.now()): string {
  const end = Number(endsAt);
  if (!Number.isFinite(end) || end <= 0) return '';
  const ms = end - now;
  if (ms <= 0) return 'ended';
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  if (h > 0) return `${h}h ${m}m left`;
  if (m > 0) return `${m}m left`;
  return '<1m left';
}
