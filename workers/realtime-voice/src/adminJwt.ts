import { SignJWT, jwtVerify } from 'jose';

export type VerifiedAdmin = { adminId: string; email: string };

export async function signAdminJwt(opts: { adminId: string; email: string; secret: string }): Promise<string> {
  const secret = new TextEncoder().encode(opts.secret);
  return await new SignJWT({ scope: 'admin' })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .setSubject(opts.adminId)
    .setAudience('circle')
    .setIssuer('circle-worker')
    .claim('email', opts.email)
    .sign(secret);
}

export async function verifyAdminJwt(bearerToken: string | undefined, secretStr: string): Promise<VerifiedAdmin | null> {
  if (!bearerToken?.trim()) return null;
  try {
    const secret = new TextEncoder().encode(secretStr);
    const { payload } = await jwtVerify(bearerToken.trim(), secret, { algorithms: ['HS256'] });
    if (payload.scope !== 'admin') return null;
    const adminId = typeof payload.sub === 'string' ? payload.sub : null;
    const email = typeof (payload as any).email === 'string' ? ((payload as any).email as string) : '';
    if (!adminId) return null;
    return { adminId, email };
  } catch {
    return null;
  }
}

export function readBearer(request: Request): string | undefined {
  const h = request.headers.get('authorization') || '';
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return undefined;
}

