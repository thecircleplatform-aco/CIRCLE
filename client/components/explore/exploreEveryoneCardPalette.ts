export type EveryoneCardPalette = {
  header: string;
  hero: string;
  border: string;
  ring: string;
  pillBg: string;
  pillText: string;
  meta: string;
};

const LIGHT: EveryoneCardPalette[] = [
  {
    header: '#0284c7',
    hero: '#e0f2fe',
    border: '#7dd3fc',
    ring: '#0ea5e9',
    pillBg: '#bae6fd',
    pillText: '#075985',
    meta: '#0369a1',
  },
  {
    header: '#7c3aed',
    hero: '#ede9fe',
    border: '#c4b5fd',
    ring: '#8b5cf6',
    pillBg: '#ddd6fe',
    pillText: '#5b21b6',
    meta: '#6d28d9',
  },
  {
    header: '#059669',
    hero: '#d1fae5',
    border: '#6ee7b7',
    ring: '#10b981',
    pillBg: '#a7f3d0',
    pillText: '#047857',
    meta: '#047857',
  },
  {
    header: '#db2777',
    hero: '#fce7f3',
    border: '#f9a8d4',
    ring: '#ec4899',
    pillBg: '#fbcfe8',
    pillText: '#9d174d',
    meta: '#be185d',
  },
  {
    header: '#d97706',
    hero: '#ffedd5',
    border: '#fdba74',
    ring: '#f59e0b',
    pillBg: '#fed7aa',
    pillText: '#9a3412',
    meta: '#c2410c',
  },
  {
    header: '#4f46e5',
    hero: '#e0e7ff',
    border: '#a5b4fc',
    ring: '#6366f1',
    pillBg: '#c7d2fe',
    pillText: '#3730a3',
    meta: '#4338ca',
  },
];

const DARK: EveryoneCardPalette[] = [
  {
    header: '#38bdf8',
    hero: 'rgba(14, 116, 144, 0.35)',
    border: 'rgba(56, 189, 248, 0.45)',
    ring: '#38bdf8',
    pillBg: 'rgba(14, 165, 233, 0.28)',
    pillText: '#bae6fd',
    meta: '#7dd3fc',
  },
  {
    header: '#a78bfa',
    hero: 'rgba(91, 33, 182, 0.32)',
    border: 'rgba(167, 139, 250, 0.42)',
    ring: '#a78bfa',
    pillBg: 'rgba(124, 58, 237, 0.32)',
    pillText: '#ddd6fe',
    meta: '#c4b5fd',
  },
  {
    header: '#34d399',
    hero: 'rgba(6, 95, 70, 0.34)',
    border: 'rgba(52, 211, 153, 0.4)',
    ring: '#34d399',
    pillBg: 'rgba(16, 185, 129, 0.28)',
    pillText: '#a7f3d0',
    meta: '#6ee7b7',
  },
  {
    header: '#f472b6',
    hero: 'rgba(157, 23, 77, 0.3)',
    border: 'rgba(244, 114, 182, 0.42)',
    ring: '#f472b6',
    pillBg: 'rgba(219, 39, 119, 0.3)',
    pillText: '#fbcfe8',
    meta: '#f9a8d4',
  },
  {
    header: '#fbbf24',
    hero: 'rgba(146, 64, 14, 0.32)',
    border: 'rgba(251, 191, 36, 0.4)',
    ring: '#fbbf24',
    pillBg: 'rgba(217, 119, 6, 0.3)',
    pillText: '#fed7aa',
    meta: '#fdba74',
  },
  {
    header: '#818cf8',
    hero: 'rgba(67, 56, 202, 0.32)',
    border: 'rgba(129, 140, 248, 0.42)',
    ring: '#818cf8',
    pillBg: 'rgba(79, 70, 229, 0.3)',
    pillText: '#c7d2fe',
    meta: '#a5b4fc',
  },
];

function hashPeerId(peerUserId: string, index: number): number {
  let h = index * 17;
  for (let i = 0; i < peerUserId.length; i += 1) {
    h = (h * 31 + peerUserId.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function everyoneCardPaletteFor(
  peerUserId: string,
  index: number,
  mode: 'light' | 'dark'
): EveryoneCardPalette {
  const set = mode === 'dark' ? DARK : LIGHT;
  return set[hashPeerId(peerUserId, index) % set.length]!;
}
