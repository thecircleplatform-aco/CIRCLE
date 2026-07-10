import type { CircleCatalogKind } from './circleCatalogApi';

export type CircleOfficialAgentAvatarVariant = 'ai_support' | 'ghost_security';

export const AI_SUPPORT_AGENT_ID = 'ai-support-agent';
export const GHOST_SECURITY_AGENT_ID = 'ghost-agent';

export function officialAgentAvatarVariantFromKind(
  kind: CircleCatalogKind | null | undefined
): CircleOfficialAgentAvatarVariant | null {
  if (kind === 'ai_support' || kind === 'ghost_security') return kind;
  return null;
}

export function officialAgentAvatarVariantFromTarget(
  target: string | null | undefined
): CircleOfficialAgentAvatarVariant | null {
  const t = String(target || '').trim().toLowerCase();
  if (t === 'ai-support' || t === 'ai_support' || t === 'circle-ai-support') return 'ai_support';
  if (t === 'ghost' || t === 'ghost-security' || t === 'ghost_security') return 'ghost_security';
  return null;
}

export function officialAgentAvatarVariantFromSenderId(
  senderId: string | null | undefined
): CircleOfficialAgentAvatarVariant | null {
  const id = String(senderId || '').trim();
  if (id === AI_SUPPORT_AGENT_ID) return 'ai_support';
  if (id === GHOST_SECURITY_AGENT_ID) return 'ghost_security';
  return null;
}

/** Maps `/ai-chat/:target` route id to catalog kind for cover avatars. */
export function miniCircleKindFromAiTarget(
  target: string | null | undefined
): CircleCatalogKind | null {
  const t = String(target || '').trim().toLowerCase();
  if (t === 'rivenn' || t === 'eddie') return 'rivenn_ai';
  if (t === 'ai-support' || t === 'ai_support' || t === 'circle-ai-support') return 'ai_support';
  if (t === 'ghost' || t === 'ghost-security' || t === 'ghost_security') return 'ghost_security';
  return null;
}
