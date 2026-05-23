import { DEFAULT_CREW_MEMBERS, mergeCrewWithDefaults } from './circleCrewDefaults';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type PublicTeamMember = {
  id: string;
  name: string;
  role: string;
  bio: string;
  focus: string;
  /** Optional: `founder` | `cofounder` for golden profile styling in Help → Crew. */
  badge?: string;
  imageSeed?: string;
  imageUrl?: string;
};

function normalizeMembers(raw: unknown): PublicTeamMember[] {
  if (!Array.isArray(raw)) return [];
  const out: PublicTeamMember[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const o = row as Record<string, unknown>;
    const id = typeof o.id === 'string' ? o.id.trim() : '';
    const name = typeof o.name === 'string' ? o.name.trim() : '';
    if (!id || !name) continue;
    const imageSeed = typeof o.imageSeed === 'string' ? o.imageSeed.trim() : '';
    const imageUrl = typeof o.imageUrl === 'string' ? o.imageUrl.trim() : '';
    const badge = typeof o.badge === 'string' ? o.badge.trim() : '';
    out.push({
      id,
      name,
      role: typeof o.role === 'string' ? o.role.trim() : '',
      bio: typeof o.bio === 'string' ? o.bio.trim() : '',
      focus: typeof o.focus === 'string' ? o.focus.trim() : '',
      ...(badge ? { badge } : {}),
      ...(imageSeed ? { imageSeed } : {}),
      ...(imageUrl ? { imageUrl } : {}),
    });
  }
  return out;
}

export function resolveTeamMemberAvatarUrl(member: Pick<PublicTeamMember, 'id' | 'imageSeed' | 'imageUrl'>): string {
  if (member.imageUrl) return member.imageUrl;
  const seed = (member.imageSeed || member.id || 'crew').trim();
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/400/400`;
}

/** Unauthenticated crew list for You → Help → Crew (`web.teamMembers` via public CMS). */
export async function fetchPublicTeamMembers(): Promise<PublicTeamMember[]> {
  const primary = circleApiBaseUrl();
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  let lastErr: Error | null = null;
  for (const api of bases) {
    try {
      const res = await fetch(`${api}/api/public/cms`);
      const json = await readJsonObjectSafe(res, 'public_cms');
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (json.ok !== true) {
        lastErr = new Error('bad_response');
        continue;
      }
      const data = json.data;
      const members =
        data && typeof data === 'object' && !Array.isArray(data)
          ? (data as Record<string, unknown>).teamMembers
          : undefined;
      const normalized = normalizeMembers(members);
      return mergeCrewWithDefaults(normalized);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  if (lastErr) console.warn('[public team]', lastErr.message);
  return mergeCrewWithDefaults(DEFAULT_CREW_MEMBERS);
}
