import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type PublicWhatsNewBadge = 'app_update' | 'release_notes';

export type PublicWhatsNewItem = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: number;
  category: string;
  badge: PublicWhatsNewBadge;
};

function normalizeItems(raw: unknown): PublicWhatsNewItem[] {
  if (!Array.isArray(raw)) return [];
  const out: PublicWhatsNewItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const o = row as Record<string, unknown>;
    const slug = typeof o.slug === 'string' ? o.slug.trim() : '';
    const title = typeof o.title === 'string' ? o.title.trim() : '';
    if (!slug || !title) continue;
    const badge = o.badge === 'release_notes' ? 'release_notes' : 'app_update';
    out.push({
      slug,
      title,
      excerpt: typeof o.excerpt === 'string' ? o.excerpt.trim() : '',
      publishedAt: typeof o.publishedAt === 'number' && Number.isFinite(o.publishedAt) ? o.publishedAt : 0,
      category: typeof o.category === 'string' ? o.category : '',
      badge,
    });
  }
  return out;
}

/** Unauthenticated feed for You → Help → What’s new (admin-pinned + release-notes categories). */
export async function fetchPublicWhatsNew(): Promise<PublicWhatsNewItem[]> {
  const primary = circleApiBaseUrl();
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  let lastErr: Error | null = null;
  for (const api of bases) {
    try {
      const res = await fetch(`${api}/api/public/whats-new`);
      const json = await readJsonObjectSafe(res, 'public_whats_new');
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (json.ok !== true) {
        lastErr = new Error('bad_response');
        continue;
      }
      return normalizeItems(json.items);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) console.warn('[public whats-new]', lastErr.message);
  return [];
}
