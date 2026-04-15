export type UserGender = 'male' | 'female' | 'other';

export function normalizeUserGender(value: unknown): UserGender {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'male' || v === 'female') return v;
  return 'other';
}

export function avatarStyleForGender(gender: unknown): {
  bg: string;
  fg: string;
  glyph: string;
} {
  const g = normalizeUserGender(gender);
  if (g === 'female') {
    return { bg: '#ec4899', fg: '#ffffff', glyph: '♀' };
  }
  if (g === 'male') {
    return { bg: '#111111', fg: '#ffffff', glyph: '♂' };
  }
  return { bg: '#334155', fg: '#f8fafc', glyph: '•' };
}
