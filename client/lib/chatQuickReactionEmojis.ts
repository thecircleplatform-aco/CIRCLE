/** Shared quick-reaction palette (chat context menu, media viewer, etc.). */
export const CHAT_QUICK_REACTION_EMOJIS = ['❤️', '🔥', '😂', '👍', '😮', '🙏'] as const;

export type ChatQuickReactionEmoji = (typeof CHAT_QUICK_REACTION_EMOJIS)[number];
