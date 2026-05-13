/**
 * Curated list for the Chats → “Our circles” hub (`OurCirclesExploreScreen`).
 * Order is display order; each `slug` must match `/api/circles/:slug/context`.
 */
export type FeaturedCommunityCircle = {
  slug: string;
  taglineEn: string;
  taglineZh: string;
};

export const FEATURED_COMMUNITY_CIRCLES: FeaturedCommunityCircle[] = [
  { slug: 'aco', taglineEn: 'Community circle', taglineZh: 'ACO 社区圈子' },
  { slug: 'dancing', taglineEn: 'Dance & movement', taglineZh: '舞蹈与律动' },
  { slug: 'hatchcore', taglineEn: 'Build, launch, grow', taglineZh: '创造、发布、成长' },
];
