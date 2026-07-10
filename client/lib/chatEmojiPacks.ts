import { CHAT_EMOJI_CATALOG } from './chatEmojiCatalog';

export type ChatEmojiPack = {
  id: string;
  label: string;
  /** Shown on the category chip */
  icon: string;
  emojis: readonly string[];
};

const PACK_DEFS: readonly { id: string; label: string; icon: string; group: string }[] = [
  { id: 'smileys', label: 'Smileys', icon: '😀', group: 'smileys-emotion' },
  { id: 'people', label: 'People', icon: '🧑', group: 'people-body' },
  { id: 'animals', label: 'Animals', icon: '🐶', group: 'animals-nature' },
  { id: 'food', label: 'Food', icon: '🍕', group: 'food-drink' },
  { id: 'travel', label: 'Travel', icon: '✈️', group: 'travel-places' },
  { id: 'activities', label: 'Activities', icon: '⚽', group: 'activities' },
  { id: 'objects', label: 'Objects', icon: '📱', group: 'objects' },
  { id: 'symbols', label: 'Symbols', icon: '❤️', group: 'symbols' },
  { id: 'flags', label: 'Flags', icon: '🏁', group: 'flags' },
];

/** Category packs built from the full Emojibase catalog (~3500+ with skin tones). */
export const CHAT_EMOJI_PACKS: readonly ChatEmojiPack[] = PACK_DEFS.map((def) => ({
  id: def.id,
  label: def.label,
  icon: def.icon,
  emojis: CHAT_EMOJI_CATALOG.filter((e) => e.g === def.group).map((e) => e.ch),
})).filter((p) => p.emojis.length > 0);

export const CHAT_EMOJI_PACK_BY_ID = Object.fromEntries(
  CHAT_EMOJI_PACKS.map((p) => [p.id, p])
) as Record<string, ChatEmojiPack>;
