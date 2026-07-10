import type { PublicTeamMember } from './publicTeamApi';

/** Default Help → Crew roster when `web.teamMembers` is empty in CMS. */
export const DEFAULT_CREW_MEMBERS: PublicTeamMember[] = [
  {
    id: 'nikil-nikesh',
    name: 'Nikil Nikesh',
    role: 'Owner & Founder · Circle',
    badge: 'founder',
    bio: 'Sri Lankan founder of Circle and ACO Network. Built the Circle platform and the Rivenn AI coach. Also known as Nikil / Nikesh.',
    focus: 'The Circle platform · ACO Network · Rivenn',
    imageSeed: 'nikil-nikesh',
  },
];

/** Legacy CMS rows — never shown in Help → Crew or merged back from admin. */
export const CREW_ROSTER_EXCLUDED_IDS = new Set(['nalina-sangeeth', 'zhang-jing-ru']);

const EXCLUDED_CREW_NAME_RE = /zhang\s*jing|张静茹|张静/i;

function isExcludedCrewMember(m: Pick<PublicTeamMember, 'id' | 'name' | 'bio' | 'badge' | 'role'> & { aliases?: string }): boolean {
  const id = String(m.id || '').trim();
  if (CREW_ROSTER_EXCLUDED_IDS.has(id)) return true;
  const name = String(m.name || '').trim();
  if (EXCLUDED_CREW_NAME_RE.test(name)) return true;
  const bio = String(m.bio || '').trim();
  if (EXCLUDED_CREW_NAME_RE.test(bio)) return true;
  const badge = String(m.badge || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (badge === 'cofounder' || badge === 'co-founder') return true;
  const role = String(m.role || '').toLowerCase();
  if (/co-?founder/.test(role) && !/nikil/i.test(name)) return true;
  return false;
}

function isFounderRosterMember(m: Pick<PublicTeamMember, 'id' | 'badge'>): boolean {
  const badge = String(m.badge || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (badge === 'founder' || badge === 'owner') return true;
  return String(m.id || '').trim() === 'nikil-nikesh';
}

/** Keep default founders on the roster even when CMS already has other saved members. */
export function mergeCrewWithDefaults(members: PublicTeamMember[]): PublicTeamMember[] {
  const saved = members.filter((m) => !isExcludedCrewMember(m));
  if (!saved.length) return [...DEFAULT_CREW_MEMBERS];
  const byId = new Map(saved.map((m) => [m.id, m]));
  const ordered: PublicTeamMember[] = [];
  for (const d of DEFAULT_CREW_MEMBERS) {
    ordered.push(byId.get(d.id) ?? d);
    byId.delete(d.id);
  }
  for (const m of byId.values()) {
    if (!isExcludedCrewMember(m) && isFounderRosterMember(m)) ordered.push(m);
  }
  return ordered.filter(isFounderRosterMember);
}
