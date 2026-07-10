export type ChatReactionEntry = {
  userId: string;
  userName: string;
  avatarUrl?: string | null;
  emoji: string;
  createdAt: number;
};

/** messageId → reactors */
export type ChatMessageReactions = Record<string, ChatReactionEntry[]>;

export const MAX_VISIBLE_REACTION_TYPES = 3;

export type ReactionGroup = {
  emoji: string;
  count: number;
  users: { userId: string; userName: string; avatarUrl?: string | null }[];
};

export function groupMessageReactions(entries: ChatReactionEntry[] | undefined): ReactionGroup[] {
  if (!entries?.length) return [];
  const map = new Map<string, ReactionGroup>();
  for (const e of entries) {
    const g = map.get(e.emoji) ?? { emoji: e.emoji, count: 0, users: [] };
    g.count += 1;
    g.users.push({ userId: e.userId, userName: e.userName, avatarUrl: e.avatarUrl });
    map.set(e.emoji, g);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.emoji.localeCompare(b.emoji));
}

export function userReactionOnMessage(
  entries: ChatReactionEntry[] | undefined,
  userId: string | null | undefined
): string | null {
  if (!userId || !entries?.length) return null;
  return entries.find((e) => e.userId === userId)?.emoji ?? null;
}

/** One reaction per user per message (Telegram-style toggle). */
export function toggleMessageReaction(
  all: ChatMessageReactions,
  messageId: string,
  userId: string,
  userName: string,
  emoji: string,
  avatarUrl?: string | null
): ChatMessageReactions {
  const list = all[messageId] ?? [];
  const mine = list.find((e) => e.userId === userId);
  if (mine?.emoji === emoji) {
    const nextList = list.filter((e) => e.userId !== userId);
    const out = { ...all };
    if (nextList.length) out[messageId] = nextList;
    else delete out[messageId];
    return out;
  }
  const withoutMine = list.filter((e) => e.userId !== userId);
  return {
    ...all,
    [messageId]: [
      ...withoutMine,
      { userId, userName, avatarUrl: avatarUrl ?? null, emoji, createdAt: Date.now() },
    ],
  };
}
