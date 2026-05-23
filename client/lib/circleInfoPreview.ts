import type { CircleContext, DiscoverCircle } from './circleSpacesApi';
import { fetchCircleContext } from './circleSpacesApi';

/** Seed data so Circle info UI can render before `/context` returns. */
export type CircleInfoPreview = {
  circleId?: string;
  slug?: string;
  title?: string;
  memberCount?: number;
  iconUrl?: string | null;
  bannerUrl?: string | null;
  rulesText?: string | null;
  isMember?: boolean;
  chatId?: string;
};

const CONTEXT_CACHE_TTL_MS = 90_000;
const contextCache = new Map<string, { at: number; ctx: CircleContext }>();

function cacheKey(slugOrId: string): string {
  return slugOrId.trim().toLowerCase();
}

export function circleInfoPreviewFromDiscover(c: DiscoverCircle): CircleInfoPreview {
  return {
    circleId: c.circleId,
    slug: c.slug || c.circleId,
    title: c.title,
    memberCount: c.memberCount,
    iconUrl: c.iconUrl,
    bannerUrl: c.bannerUrl,
    rulesText: c.rulesText,
    isMember: c.isMember,
    chatId: c.chatId,
  };
}

export function peekCachedCircleContext(slugOrId: string): CircleContext | null {
  const hit = contextCache.get(cacheKey(slugOrId));
  if (!hit) return null;
  if (Date.now() - hit.at > CONTEXT_CACHE_TTL_MS) {
    contextCache.delete(cacheKey(slugOrId));
    return null;
  }
  return hit.ctx;
}

export function primeCircleContextCache(slugOrId: string, ctx: CircleContext): void {
  contextCache.set(cacheKey(slugOrId), { at: Date.now(), ctx });
}

export function prefetchCircleContext(userId: string, slugOrId: string): void {
  const key = cacheKey(slugOrId);
  if (contextCache.has(key)) return;
  void fetchCircleContext(userId, slugOrId)
    .then((ctx) => primeCircleContextCache(slugOrId, ctx))
    .catch(() => {});
}

export async function fetchCircleContextCached(
  userId: string,
  slugOrId: string
): Promise<CircleContext> {
  const cached = peekCachedCircleContext(slugOrId);
  if (cached) return cached;
  const ctx = await fetchCircleContext(userId, slugOrId);
  primeCircleContextCache(slugOrId, ctx);
  return ctx;
}
