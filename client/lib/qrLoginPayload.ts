const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Extract a QR login challenge id from scanned text (URL, custom scheme, raw UUID, or JSON).
 */
export function parseQrChallengeId(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  const cParam = s.match(/(?:\?|&)c=([0-9a-f-]{36})/i);
  if (cParam?.[1] && UUID_RE.test(cParam[1])) return cParam[1];
  if (UUID_RE.test(s)) return s;
  try {
    const j = JSON.parse(s) as { challengeId?: string; c?: string };
    const id = j.challengeId || j.c;
    if (typeof id === 'string' && UUID_RE.test(id)) return id;
  } catch {
    /* ignore */
  }
  return null;
}

export function buildQrLoginPayload(challengeId: string): string {
  return `circle://qr-login?c=${encodeURIComponent(challengeId)}`;
}
