import { pickCircleCoverImage } from './circleCoverImage';

/**
 * Best image to show as a circle "profile photo" in lists and headers:
 * custom icon, else banner, else a stable topic-based stock image from title/slug.
 */
export function resolveCircleAvatarUrl(params: {
  iconUrl?: string | null;
  bannerUrl?: string | null;
  title: string;
  slug: string;
  rulesText?: string | null;
}): string {
  const icon = params.iconUrl?.trim();
  if (icon) return icon;
  const banner = params.bannerUrl?.trim();
  if (banner) return banner;
  return pickCircleCoverImage({
    title: params.title,
    slug: params.slug,
    rulesText: params.rulesText ?? null,
  });
}
