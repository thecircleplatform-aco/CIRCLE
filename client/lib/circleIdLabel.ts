/** Display handle for Circle ID (e.g. `@CI******`). */
export function circleIdLabel(circleId: string | null | undefined): string | null {
  const raw = circleId?.trim();
  if (!raw) return null;
  return raw.startsWith('@') ? raw : `@${raw}`;
}
