/**
 * Client-side index derived from authoritative fields on each `/api/circles` poll:
 * `last_activity_at` + `member_count`. Not latency or financial pricing.
 */
export function circlePulseIndex(lastActivityAt: number, memberCount: number, now = Date.now()): number {
  const t = typeof lastActivityAt === 'number' && lastActivityAt > 0 ? lastActivityAt : 0;
  const ageHr = Math.max(0, (now - t) / 3_600_000);
  const recency = Math.exp(-Math.min(72, ageHr) / 5);
  const members = Number.isFinite(memberCount) ? Math.max(0, memberCount) : 0;
  const sizeBoost = Math.min(1, Math.log10(11 + members) / Math.log10(511));
  const raw = Math.round(12 + recency * 68 + sizeBoost * 20);
  return Math.min(100, Math.max(6, raw));
}
