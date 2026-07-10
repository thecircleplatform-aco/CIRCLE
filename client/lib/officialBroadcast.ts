import {
  CIRCLE_OFFICIAL_DISPLAY,
  CIRCLE_OFFICIAL_USER_ID,
} from './officialPublisher';

/** System mini-circle kind — not listed in Mart. */
export const CIRCLE_BROADCAST_KIND = 'circle_broadcast' as const;

export const CIRCLE_BROADCAST_ROW_ID = 'mini:circle_broadcast';

export const OFFICIAL_BROADCAST_DM_ROW_ID = `dm:${CIRCLE_OFFICIAL_USER_ID}`;

/** Opens the shared official announcements group chat. */
export function officialBroadcastGroupRowId(chatId: string): string {
  return `group:${String(chatId || '').trim()}`;
}

export function isOfficialBroadcastDmPeer(peerUserId: string): boolean {
  return String(peerUserId || '').trim() === CIRCLE_OFFICIAL_USER_ID;
}

export function isOfficialBroadcastDmRowId(rowId: string): boolean {
  return rowId === OFFICIAL_BROADCAST_DM_ROW_ID;
}

export function isCircleBroadcastMiniRowId(rowId: string): boolean {
  return rowId === CIRCLE_BROADCAST_ROW_ID;
}

export function officialBroadcastDmTitle(): string {
  return CIRCLE_OFFICIAL_DISPLAY;
}

/** System/agent peers that must never appear as normal personal DM rows. */
export const HIDDEN_SYSTEM_DM_PEER_IDS = new Set([
  CIRCLE_OFFICIAL_USER_ID,
  'ai-support-agent',
  'eddie-agent',
  'ghost-agent',
]);

export function isHiddenSystemDmPeer(peerUserId: string): boolean {
  const peer = String(peerUserId || '').trim();
  if (!peer) return true;
  if (HIDDEN_SYSTEM_DM_PEER_IDS.has(peer)) return true;
  if (peer.startsWith('support:')) return true;
  return false;
}

/** Mart mini-circles that must not appear as personal Chats rows (still in Mart). */
export const CHATS_LIST_HIDDEN_MINI_CIRCLE_KINDS = new Set<string>(['ai_support']);
