const TOPIC_IMAGE_MAP: Array<{ match: RegExp; url: string }> = [
  {
    match: /\b(ai|tech|code|dev|robot|machine|future)\b/i,
    url: 'https://images.unsplash.com/photo-1677442136019-21780ecad995?auto=format&fit=crop&w=1600&q=80',
  },
  {
    match: /\b(music|song|dj|audio|beat|studio)\b/i,
    url: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1600&q=80',
  },
  {
    match: /\b(language|speak|culture|global|world|translate)\b/i,
    url: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=1600&q=80',
  },
  {
    match: /\b(game|gaming|esports|console|pc)\b/i,
    url: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=1600&q=80',
  },
  {
    match: /\b(study|learn|book|exam|focus|productivity)\b/i,
    url: 'https://images.unsplash.com/photo-1501504905252-473c47e087f8?auto=format&fit=crop&w=1600&q=80',
  },
  {
    match: /\b(travel|trip|city|flight|adventure)\b/i,
    url: 'https://images.unsplash.com/photo-1488085061387-422e29b40080?auto=format&fit=crop&w=1600&q=80',
  },
];

const FALLBACK_COVERS = [
  'https://images.unsplash.com/photo-1526498460520-4c246339dccb?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1519999482648-25049ddd37b1?auto=format&fit=crop&w=1600&q=80',
  'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1600&q=80',
];

export function allFallbackCircleCovers(): string[] {
  return [...FALLBACK_COVERS];
}

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h << 5) - h + seed.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

export function pickCircleCoverImage(params: { title: string; slug: string; rulesText?: string | null }): string {
  const blob = `${params.title} ${params.slug} ${params.rulesText || ''}`.toLowerCase();
  for (const row of TOPIC_IMAGE_MAP) {
    if (row.match.test(blob)) return row.url;
  }
  const idx = hashSeed(params.slug || params.title || 'circle') % FALLBACK_COVERS.length;
  return FALLBACK_COVERS[idx];
}

export function estimateOnlineCount(memberCount: number): number {
  if (!Number.isFinite(memberCount) || memberCount <= 0) return 0;
  const raw = Math.round(Math.max(1, memberCount * 0.08));
  return Math.min(raw, memberCount);
}
