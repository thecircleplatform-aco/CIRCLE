export type VerificationStarVariant =
  | 'company'
  | 'verified_person'
  | 'verified_circle'
  | 'vvip'
  | 'pro';

export type VerificationStarTone = {
  fill: string;
  edge: string;
  glow: string;
  dust: string;
};

export const VERIFICATION_STAR_TONES: Record<VerificationStarVariant, VerificationStarTone> = {
  company: {
    fill: '#229ED9',
    edge: '#1a8fc8',
    glow: 'rgba(255, 214, 102, 0.55)',
    dust: 'rgba(255, 200, 80, 0.95)',
  },
  verified_person: {
    fill: '#22c55e',
    edge: '#16a34a',
    glow: 'rgba(134, 239, 172, 0.5)',
    dust: 'rgba(187, 247, 208, 0.95)',
  },
  verified_circle: {
    fill: '#a855f7',
    edge: '#9333ea',
    glow: 'rgba(216, 180, 254, 0.55)',
    dust: 'rgba(233, 213, 255, 0.95)',
  },
  vvip: {
    fill: '#eab308',
    edge: '#ca8a04',
    glow: 'rgba(253, 224, 71, 0.6)',
    dust: 'rgba(255, 237, 153, 0.98)',
  },
  pro: {
    fill: '#94a3b8',
    edge: '#64748b',
    glow: 'rgba(226, 232, 240, 0.55)',
    dust: 'rgba(248, 250, 252, 0.95)',
  },
};

export type VerificationStarLegendRow = {
  variant: VerificationStarVariant;
  title: string;
  description: string;
};

export const VERIFICATION_STAR_LEGEND: VerificationStarLegendRow[] = [
  {
    variant: 'company',
    title: 'Blue star',
    description: 'Official Circle company & base system circles.',
  },
  {
    variant: 'verified_person',
    title: 'Green star',
    description: 'Verified people with a trusted identity.',
  },
  {
    variant: 'verified_circle',
    title: 'Purple star',
    description: 'Verified circles with an approved certificate.',
  },
  {
    variant: 'vvip',
    title: 'Gold star',
    description: 'VVIP members with premium Circle status.',
  },
  {
    variant: 'pro',
    title: 'Silver star',
    description: 'Pro members with an active subscription.',
  },
];
