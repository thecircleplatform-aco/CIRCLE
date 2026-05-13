export type MartDeptId = 'all' | 'flash' | 'gadgets' | 'fashion' | 'home' | 'spaces';

export type MartDeal = {
  id: string;
  category: Exclude<MartDeptId, 'all' | 'spaces'>;
  title: string;
  image: string;
  price: number;
  compareAt?: number;
  rating: number;
  reviewCount: number;
  badge?: string;
};

/** Curated mock shelf — Daraz-like density; deals are demo-only (no checkout). */
export const MART_MOCK_DEALS: MartDeal[] = [
  {
    id: 'deal-flash-1',
    category: 'flash',
    title: 'Wireless earbuds ANC — midnight case',
    image: 'https://picsum.photos/seed/cm-earbuds/720/720',
    price: 42.9,
    compareAt: 79.99,
    rating: 4.8,
    reviewCount: 9213,
    badge: '-46%',
  },
  {
    id: 'deal-gadget-1',
    category: 'gadgets',
    title: 'Ultra-slim power bank 20,000mAh PD',
    image: 'https://picsum.photos/seed/cm-powerbank/720/720',
    price: 36.5,
    compareAt: 54.0,
    rating: 4.6,
    reviewCount: 4421,
    badge: 'Hot',
  },
  {
    id: 'deal-fashion-1',
    category: 'fashion',
    title: 'Minimal canvas sneakers — unisex',
    image: 'https://picsum.photos/seed/cm-sneaker/720/720',
    price: 28.0,
    compareAt: 41.0,
    rating: 4.4,
    reviewCount: 883,
  },
  {
    id: 'deal-home-1',
    category: 'home',
    title: 'Smart LED desk lamp — warm & cool',
    image: 'https://picsum.photos/seed/cm-lamp/720/720',
    price: 59.0,
    compareAt: 89.0,
    rating: 4.7,
    reviewCount: 1204,
    badge: 'Sale',
  },
  {
    id: 'deal-flash-2',
    category: 'flash',
    title: 'Fitness band — AMOLED, 14-day battery',
    image: 'https://picsum.photos/seed/cm-band/720/720',
    price: 49.99,
    compareAt: 119.0,
    rating: 4.5,
    reviewCount: 6677,
    badge: '-58%',
  },
  {
    id: 'deal-gadget-2',
    category: 'gadgets',
    title: 'Mechanical keyboard — tactile, RGB',
    image: 'https://picsum.photos/seed/cm-keyboard/720/720',
    price: 74.0,
    compareAt: 110.0,
    rating: 4.9,
    reviewCount: 356,
  },
  {
    id: 'deal-fashion-2',
    category: 'fashion',
    title: 'Merino crew sweater — winter core',
    image: 'https://picsum.photos/seed/cm-sweater/720/720',
    price: 45.0,
    compareAt: 68.0,
    rating: 4.3,
    reviewCount: 2156,
  },
  {
    id: 'deal-home-2',
    category: 'home',
    title: 'Ceramic cookware set — 8 pieces',
    image: 'https://picsum.photos/seed/cm-cookware/720/720',
    price: 129.0,
    compareAt: 199.0,
    rating: 4.6,
    reviewCount: 501,
    badge: '-35%',
  },
];

export function martDealMatchesSearch(deal: MartDeal, q: string): boolean {
  if (!q.trim()) return true;
  const s = q.trim().toLowerCase();
  return deal.title.toLowerCase().includes(s);
}

export function bucksFromCircleId(circleId: string): { price: number; compareAt: number } {
  let h = 0;
  for (let i = 0; i < circleId.length; i++) h = (h * 31 + circleId.charCodeAt(i)) >>> 0;
  const price = 18 + (h % 220) + ((h >> 3) % 90) / 100;
  const bump = 12 + (h % 80);
  return { price: Math.round(price * 100) / 100, compareAt: Math.round((price + bump) * 100) / 100 };
}

export function ratingFromCircleId(circleId: string): { rating: number; reviews: number } {
  let h = 0;
  for (let i = 0; i < circleId.length; i++) h = (h * 37 + circleId.charCodeAt(i)) >>> 0;
  const rating = Math.round((4.1 + (h % 80) / 100) * 10) / 10;
  const reviews = 40 + (h % 9600);
  return { rating, reviews };
}
