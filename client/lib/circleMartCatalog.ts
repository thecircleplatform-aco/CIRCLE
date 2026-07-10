export type MartListingType =
  | 'apps'
  | 'digital'
  | 'physical'
  | 'freelance'
  | 'skills'
  | 'services'
  | 'games'
  | 'tools'
  | 'assets'
  | 'templates'
  | 'other';

export type MartDeptId = 'all' | MartListingType;

export type MartListingStatus = 'pending' | 'approved' | 'rejected';

/** Marketplace listing — apps, freelance, skills, digital & physical (no Circle shipping). */
export type MartListing = {
  id: string;
  type: MartListingType;
  title: string;
  description: string;
  image: string;
  images?: string[];
  price?: number;
  compareAt?: number;
  builderUserId: string;
  builderName?: string;
  builderAvatarUrl?: string | null;
  circleId?: string;
  circleTitle?: string;
  tags?: string[];
  externalLink?: string;
  deliveryNote?: string;
  status?: MartListingStatus;
  isFeatured?: boolean;
  viewCount?: number;
  rating?: number;
  reviewCount?: number;
  badge?: string;
};

export type MartSellerQuota = {
  used: number;
  limit: number | null;
  unlimited: boolean;
  canCreateMore: boolean;
  upgradeRequired: boolean;
  upgradeFeatureId: string;
  upgradePriceUsd: number;
  upgradeLabel: string;
};

export type MartSellerAccount = {
  userId: string;
  connectStatus: string;
  cardLast4?: string | null;
  cardBrand?: string | null;
  payoutsEnabled: boolean;
  onboardingUrl?: string | null;
};

/** @deprecated */
export type MartDeal = MartListing & { category: MartListingType; compareAt?: number };

export const MART_FREE_LISTING_LIMIT = 5;

export const MART_DEPT_ORDER: MartDeptId[] = [
  'all',
  'apps',
  'digital',
  'physical',
  'freelance',
  'skills',
  'services',
  'games',
  'tools',
  'assets',
  'templates',
  'other',
];

export const MART_CREATOR_LISTINGS: MartListing[] = [
  {
    id: 'listing-app-1',
    type: 'apps',
    title: 'Habit Stack — daily goals mini-app',
    description:
      'Progressive web app for circle accountability. Install link + source included. Built for fitness circles.',
    image: 'https://picsum.photos/seed/cm-app/720/720',
    images: [
      'https://picsum.photos/seed/cm-app/720/720',
      'https://picsum.photos/seed/cm-app2/720/720',
    ],
    price: 14.99,
    compareAt: 24.99,
    builderUserId: 'demo-builder-1',
    builderName: 'Nova',
    circleTitle: 'Indie Builders',
    tags: ['pwa', 'productivity'],
    deliveryNote: 'Instant download link after purchase.',
    status: 'approved',
    badge: 'Best seller',
  },
  {
    id: 'listing-freelance-1',
    type: 'freelance',
    title: 'Logo + banner pack for your circle',
    description: '3 concepts, 2 revision rounds, delivered in 48h. Portfolio in profile.',
    image: 'https://picsum.photos/seed/cm-freelance/720/720',
    price: 85,
    builderUserId: 'demo-builder-2',
    builderName: 'Harbor Design',
    tags: ['design', 'branding'],
    deliveryNote: 'Digital files via DM — no shipping.',
    status: 'approved',
  },
  {
    id: 'listing-skills-1',
    type: 'skills',
    title: '1:1 React Native coaching (60 min)',
    description: 'Screen share session — debugging, architecture, or Expo help for your side project.',
    image: 'https://picsum.photos/seed/cm-coach/720/720',
    price: 45,
    builderUserId: 'demo-builder-3',
    builderName: 'Lumen',
    tags: ['mentoring', 'mobile'],
    status: 'approved',
    badge: 'Top rated',
  },
  {
    id: 'listing-digital-1',
    type: 'digital',
    title: 'Synthwave sample pack — 120 loops',
    description: 'Royalty-free WAV + stems for circle creators and streamers.',
    image: 'https://picsum.photos/seed/cm-samples/720/720',
    price: 19,
    compareAt: 29,
    builderUserId: 'demo-builder-4',
    builderName: 'Echo',
    circleTitle: 'Music Lab',
    tags: ['audio', 'royalty-free'],
    status: 'approved',
  },
  {
    id: 'listing-physical-1',
    type: 'physical',
    title: 'Handmade ceramic mug — circle edition',
    description: 'Limited run for Local Makers circle. Pickup at meetups only — seller ships locally if arranged.',
    image: 'https://picsum.photos/seed/cm-mug/720/720',
    price: 32,
    builderUserId: 'demo-builder-5',
    builderName: 'Urban Clay',
    tags: ['handmade', 'local'],
    deliveryNote: 'Circle does not deliver — coordinate pickup or local shipping with seller.',
    status: 'approved',
  },
  {
    id: 'listing-services-1',
    type: 'services',
    title: 'Community moderation setup',
    description: 'Rules doc, mod playbook, and 30-day escalation template for new circles.',
    image: 'https://picsum.photos/seed/cm-mod/720/720',
    price: 120,
    builderUserId: 'demo-builder-6',
    builderName: 'Signal Ops',
    tags: ['moderation', 'consulting'],
    status: 'approved',
  },
  {
    id: 'listing-game-1',
    type: 'games',
    title: 'Pixel Quest — co-op dungeon crawler',
    description: 'Browser mini-game built for the Music circle game jam.',
    image: 'https://picsum.photos/seed/cm-game/720/720',
    price: 0,
    builderUserId: 'demo-builder-7',
    builderName: 'Patch Games',
    tags: ['web', 'multiplayer'],
    badge: 'Free',
    status: 'approved',
  },
];

export const MART_MOCK_DEALS: MartDeal[] = MART_CREATOR_LISTINGS.map((l) => ({
  ...l,
  category: l.type,
  rating: l.rating ?? 4.6,
  reviewCount: l.reviewCount ?? 128,
}));

export function martListingMatchesSearch(listing: MartListing, q: string): boolean {
  if (!q.trim()) return true;
  const s = q.trim().toLowerCase();
  const hay = [
    listing.title,
    listing.description,
    listing.builderName ?? '',
    listing.circleTitle ?? '',
    listing.type,
    ...(listing.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(s);
}

export const martDealMatchesSearch = martListingMatchesSearch;

export function listingToDealTile(listing: MartListing): MartDeal {
  return {
    ...listing,
    category: listing.type,
    rating: listing.rating ?? 4.5,
    reviewCount: listing.reviewCount ?? 42,
  };
}

export function apiListingToMartListing(raw: Record<string, unknown>): MartListing {
  const typeRaw = String(raw.type ?? 'other').toLowerCase();
  const type = (MART_DEPT_ORDER.includes(typeRaw as MartDeptId) && typeRaw !== 'all'
    ? typeRaw
    : 'other') as MartListingType;
  const priceRaw = raw.price;
  const price = priceRaw == null || priceRaw === '' ? undefined : Number(priceRaw);
  const compareRaw = raw.compareAt;
  const compareAt = compareRaw == null || compareRaw === '' ? undefined : Number(compareRaw);
  const imagesRaw = raw.images;
  const images = Array.isArray(imagesRaw) ? imagesRaw.map((u) => String(u)) : [];
  const primary = String(raw.mediaUrl ?? raw.image ?? images[0] ?? '');
  return {
    id: String(raw.id ?? ''),
    type,
    title: String(raw.title ?? 'Listing'),
    description: String(raw.description ?? ''),
    image: primary,
    images: images.length ? images : primary ? [primary] : [],
    price: Number.isFinite(price) ? price : undefined,
    compareAt: Number.isFinite(compareAt) ? compareAt : undefined,
    builderUserId: String(raw.builderUserId ?? ''),
    builderName: raw.builderName != null ? String(raw.builderName) : undefined,
    builderAvatarUrl: raw.builderAvatarUrl != null ? String(raw.builderAvatarUrl) : null,
    circleId: raw.circleId != null ? String(raw.circleId) : undefined,
    circleTitle: raw.circleTitle != null ? String(raw.circleTitle) : undefined,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => String(t)) : [],
    externalLink: raw.externalLink != null ? String(raw.externalLink) : undefined,
    deliveryNote: raw.deliveryNote != null ? String(raw.deliveryNote) : undefined,
    status: raw.status != null ? (String(raw.status) as MartListingStatus) : undefined,
    isFeatured: Boolean(raw.isFeatured),
    viewCount: Number(raw.viewCount ?? 0),
  };
}

export function formatMartPrice(price?: number): string {
  if (price == null || price === 0) return 'Free';
  return `$${price.toFixed(2)}`;
}
