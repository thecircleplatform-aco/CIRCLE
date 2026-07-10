import type { CircleCatalogKind } from './circleCatalogApi';

/** Telegram-style Noto emoji avatars for mini-circle chats (Mart cards keep cover art). */
export const MINI_CIRCLE_AVATAR_EMOJI: Partial<Record<CircleCatalogKind, string>> = {
  circle_studio: '🛠️',
  circle_manager: '⚙️',
  translator: '🌐',
  web_console: '🔗',
  family: '👨‍👩‍👧‍👦',
  class_study: '🎓',
  circle_notes: '📝',
  smart_reminders: '⏰',
};

export function miniCircleAvatarEmoji(kind: CircleCatalogKind): string | null {
  return MINI_CIRCLE_AVATAR_EMOJI[kind] ?? null;
}

export function usesRivennMascotAvatar(kind: CircleCatalogKind): boolean {
  return kind === 'rivenn_ai';
}
