/** Canonical public policy URL (Circle home site). */
export const CIRCLE_PUBLIC_PRIVACY_POLICY_URL = 'https://home.thecircleplatform.org/privacy';

const DEFAULT_PUBLIC_BLOG_ORIGIN = 'https://home.thecircleplatform.org';

/** Marketing/blog site (posts live at `/blog/:slug`). Override in client `.env` when the public site runs elsewhere. */
export function circlePublicBlogOrigin(): string {
  const raw = process.env.EXPO_PUBLIC_CIRCLE_BLOG_ORIGIN?.trim();
  if (raw) return raw.replace(/\/+$/, '');
  return DEFAULT_PUBLIC_BLOG_ORIGIN;
}

export function circleBlogPostUrl(slug: string): string {
  const s = String(slug || '').trim();
  return `${circlePublicBlogOrigin()}/blog/${encodeURIComponent(s)}`;
}
