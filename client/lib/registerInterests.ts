/** Interest tags for signup and community discovery. */
export const REGISTER_INTEREST_OPTIONS = [
  'Gaming',
  'Music',
  'Tech',
  'Anime',
  'Sports',
  'Movies',
  'Art',
  'Business',
  'Study',
  'Fitness',
  'Travel',
  'Food',
  'Photography',
  'Fashion',
  'Local events',
  'Crypto',
  'Books',
  'Cars',
  'Coding',
  'Design',
  'Podcasts',
  'Nature',
  'Pets',
  'Science',
  'History',
  'Comedy',
  'Dance',
  'Skate',
  'Fashion',
  'Volunteering',
  'Startups',
  'K-pop',
  'Manga',
  'Board games',
  'Cooking',
] as const;

export type RegisterInterest = (typeof REGISTER_INTEREST_OPTIONS)[number];

export const MIN_REGISTER_INTERESTS = 2;
export const MIN_SELF_DESCRIPTION_CHARS = 20;
export const MAX_CUSTOM_INTEREST_LEN = 24;
export const MAX_INTERESTS_TOTAL = 12;

/** Deduplicated preset list for chip grid. */
export const REGISTER_INTEREST_PRESETS = [
  ...new Set(REGISTER_INTEREST_OPTIONS.map((x) => x.trim())),
] as string[];

export function normalizeCustomInterest(raw: string): string | null {
  const t = raw.trim().replace(/\s+/g, ' ');
  if (t.length < 2 || t.length > MAX_CUSTOM_INTEREST_LEN) return null;
  return t;
}
