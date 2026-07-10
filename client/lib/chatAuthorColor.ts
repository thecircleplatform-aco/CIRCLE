import type { ChatListMessage } from './circleMessagesApi';

const EDDIE_AGENT_ID = 'eddie-agent';
const GHOST_AGENT_ID = 'ghost-agent';

/** Thread / chat name colors: AI = yellow, people = purple. */
const COLORS = {
  ai: { light: '#ca8a04', dark: '#facc15' },
  ghost: { light: '#b91c1c', dark: '#f87171' },
  member: { light: '#7e22ce', dark: '#c084fc' },
  self: { light: '#6d28d9', dark: '#e879f9' },
} as const;

export function chatAuthorColorFromSeed(_seed: string, darkMode = false): string {
  return darkMode ? COLORS.member.dark : COLORS.member.light;
}

export function chatAuthorColorForMessage(
  msg: ChatListMessage,
  currentUserId: string | null,
  darkMode = false
): string {
  if (msg.kind === 'image_pending' || msg.kind === 'video_pending') {
    return darkMode ? COLORS.self.dark : COLORS.self.light;
  }
  const sid = 'senderId' in msg && typeof msg.senderId === 'string' ? msg.senderId : '';
  if (sid && currentUserId && sid === currentUserId) {
    return darkMode ? COLORS.self.dark : COLORS.self.light;
  }
  if (sid === EDDIE_AGENT_ID) return darkMode ? COLORS.ai.dark : COLORS.ai.light;
  if (sid === GHOST_AGENT_ID) return darkMode ? COLORS.ghost.dark : COLORS.ghost.light;
  const dn =
    'senderDisplayName' in msg &&
    typeof (msg as { senderDisplayName?: string }).senderDisplayName === 'string'
      ? (msg as { senderDisplayName?: string }).senderDisplayName!.trim().toLowerCase()
      : '';
  if (dn.includes('eddie') || dn.includes('rivenn')) return darkMode ? COLORS.ai.dark : COLORS.ai.light;
  if (dn.includes('ghost')) return darkMode ? COLORS.ghost.dark : COLORS.ghost.light;
  return darkMode ? COLORS.member.dark : COLORS.member.light;
}
