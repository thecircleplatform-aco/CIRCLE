import type { PublicTeamMember } from './publicTeamApi';

/** Default Help → Crew roster when `web.teamMembers` is empty in CMS. */
export const DEFAULT_CREW_MEMBERS: PublicTeamMember[] = [
  {
    id: 'nikil-nikesh',
    name: 'Nikil Nikesh',
    role: 'Owner & Founder',
    badge: 'founder',
    bio: 'Sri Lankan founder of Circle and ACO Network. The Splash Pro / Eddie persona in chat. Also known as Nikil / Nikesh.',
    focus: 'The Circle platform · ACO Network',
    imageSeed: 'nikil-nikesh',
  },
  {
    id: 'zhang-jing-ru',
    name: 'Zhang Jing-Ru',
    role: 'Co-founder · UI/UX',
    badge: 'cofounder',
    bio: 'Chinese co-founder (张静茹). Nikil’s main product partner; co-built Circle’s direction and designed the app UI/UX.',
    focus: 'UI/UX · Product design',
    imageSeed: 'zhang-jing-ru',
  },
];

/** Legacy CMS rows — never shown in Help → Crew or merged back from admin. */
export const CREW_ROSTER_EXCLUDED_IDS = new Set(['nalina-sangeeth']);

function isExcludedCrewMember(m: Pick<PublicTeamMember, 'id'>): boolean {
  return CREW_ROSTER_EXCLUDED_IDS.has(String(m.id || '').trim());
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
    if (!isExcludedCrewMember(m)) ordered.push(m);
  }
  return ordered;
}
