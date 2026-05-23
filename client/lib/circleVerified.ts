import type { CircleCertificateInfo, CircleContext } from './circleSpacesApi';

export const COMPANY_CIRCLE_SLUGS = new Set(['aco', 'main', 'live', 'splshpro']);

/** Pinned to top of Explore Public tab (server also injects these). */
export const EXPLORE_PINNED_SLUGS = ['aco', 'splshpro'] as const;

export function pinExploreCirclesFirst(circles: { circleId: string; slug: string }[]): typeof circles {
  const bySlug = new Map(circles.map((c) => [c.slug.toLowerCase(), c]));
  const head: typeof circles = [];
  for (const slug of EXPLORE_PINNED_SLUGS) {
    const hit = bySlug.get(slug);
    if (hit) {
      head.push(hit);
      bySlug.delete(slug);
    }
  }
  const rest = circles.filter((c) => !head.some((h) => h.circleId === c.circleId));
  return [...head, ...rest];
}

export function isCircleVerified(
  circle: Pick<CircleContext, 'certificate' | 'isVerified'> | { certificate?: CircleCertificateInfo | null; isVerified?: boolean }
): boolean {
  if (circle.isVerified === true) return true;
  return circle.certificate?.status === 'approved';
}

export function isCompanyCircleSlug(slugOrId: string | undefined): boolean {
  const k = String(slugOrId || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '');
  return COMPANY_CIRCLE_SLUGS.has(k);
}
