import { jwtVerify } from 'jose';

export type VerifiedUser = { userId: string };

/**
 * Verifies the same HS256 access tokens as `server/authService.js` (`signAccess` / `verifyAccessToken`).
 */
export async function verifyCircleAccessToken(
  bearerToken: string | undefined,
  jwtSecret: string
): Promise<VerifiedUser | null> {
  if (!bearerToken?.trim()) return null;
  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const { payload } = await jwtVerify(bearerToken.trim(), secret, { algorithms: ['HS256'] });
    if (payload.scope !== 'access') return null;
    const userId = typeof payload.sub === 'string' ? payload.sub : null;
    if (!userId || userId.length < 8) return null;
    return { userId };
  } catch {
    return null;
  }
}

export function readBearer(request: Request): string | undefined {
  const h = request.headers.get('authorization') || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return undefined;
}
