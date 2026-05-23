import type { PublicTeamMember } from './publicTeamApi';

export type CrewBadgeTier = 'founder' | 'cofounder';

export const CREW_GOLD = {
  border: '#d4af37',
  borderDark: '#b8860b',
  ring: '#eab308',
  ringDark: '#fbbf24',
  badgeBg: '#fef3c7',
  badgeBgDark: 'rgba(234,179,8,0.28)',
  badgeText: '#92400e',
  badgeTextDark: '#fde68a',
  cardTint: '#fffbeb',
  cardTintDark: 'rgba(120,53,15,0.22)',
  name: '#b45309',
  nameDark: '#fcd34d',
} as const;

export function resolveCrewBadgeTier(
  member: Pick<PublicTeamMember, 'badge' | 'role'>
): CrewBadgeTier | null {
  const b = String(member.badge || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (b === 'founder' || b === 'owner') return 'founder';
  if (b === 'cofounder' || b === 'co-founder') return 'cofounder';

  const role = String(member.role || '').toLowerCase();
  if (/co-?founder|co founder/.test(role)) return 'cofounder';
  if (/\bfounder\b|\bowner\b/.test(role)) return 'founder';
  return null;
}
