/** Canonical public policy URLs (Circle home site). */
export const CIRCLE_PUBLIC_PRIVACY_POLICY_URL = 'https://home.thecircleplatform.org/privacy';
export const CIRCLE_PUBLIC_TERMS_URL = 'https://home.thecircleplatform.org/terms';
export const CIRCLE_PUBLIC_COMMUNITY_RULES_URL = 'https://home.thecircleplatform.org/rules';
export const CIRCLE_PUBLIC_GHOST_SECURITY_URL = 'https://home.thecircleplatform.org/ghost-security';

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
