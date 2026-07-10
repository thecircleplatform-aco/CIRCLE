/** Animated 3D-style quick reactions (Noto Emoji Animation, bundled under assets/reactions/). */

export type ChatReactionId =
  | 'heart'
  | 'fire'
  | 'laugh'
  | 'thumbs-up'
  | 'surprised'
  | 'pray'
  | 'party'
  | 'clap'
  | 'think'
  | 'cry'
  | 'thumbs-down'
  | 'mind-blown'
  | 'angry'
  | 'hundred'
  | 'eyes'
  | 'love-face'
  | 'handshake'
  | 'sparkles'
  | 'broken-heart'
  | 'star-struck';

export type ChatReactionDef = {
  id: ChatReactionId;
  /** Stored in local reaction state / server payloads. */
  emoji: string;
  label: string;
  /** Noto Emoji Animation codepoint slug (assets/reactions/{codepoint}.json). */
  codepoint: string;
  /** Shown in the floating quick bar beside a message. */
  quick: boolean;
};

export const CHAT_REACTION_PACK: readonly ChatReactionDef[] = [
  { id: 'heart', emoji: '❤️', label: 'Heart', codepoint: '2764', quick: true },
  { id: 'fire', emoji: '🔥', label: 'Fire', codepoint: '1f525', quick: true },
  { id: 'laugh', emoji: '😂', label: 'Laugh', codepoint: '1f602', quick: true },
  { id: 'thumbs-up', emoji: '👍', label: 'Thumbs up', codepoint: '1f44d', quick: true },
  { id: 'surprised', emoji: '😮', label: 'Surprised', codepoint: '1f62e', quick: true },
  { id: 'pray', emoji: '🙏', label: 'Thanks', codepoint: '1f64f', quick: true },
  { id: 'party', emoji: '🎉', label: 'Party', codepoint: '1f389', quick: true },
  { id: 'clap', emoji: '👏', label: 'Clap', codepoint: '1f44f', quick: true },
  { id: 'think', emoji: '🤔', label: 'Thinking', codepoint: '1f914', quick: false },
  { id: 'cry', emoji: '😭', label: 'Cry', codepoint: '1f62d', quick: false },
  { id: 'thumbs-down', emoji: '👎', label: 'Thumbs down', codepoint: '1f44e', quick: false },
  { id: 'mind-blown', emoji: '🤯', label: 'Mind blown', codepoint: '1f92f', quick: false },
  { id: 'angry', emoji: '😡', label: 'Angry', codepoint: '1f621', quick: false },
  { id: 'hundred', emoji: '💯', label: '100', codepoint: '1f4af', quick: false },
  { id: 'eyes', emoji: '👀', label: 'Eyes', codepoint: '1f440', quick: false },
  { id: 'love-face', emoji: '🥰', label: 'Love', codepoint: '1f970', quick: false },
  { id: 'handshake', emoji: '🤝', label: 'Handshake', codepoint: '1f91d', quick: false },
  { id: 'sparkles', emoji: '✨', label: 'Sparkles', codepoint: '2728', quick: false },
  { id: 'broken-heart', emoji: '💔', label: 'Broken heart', codepoint: '1f494', quick: false },
  { id: 'star-struck', emoji: '🤩', label: 'Star struck', codepoint: '1f929', quick: false },
] as const;

export const CHAT_QUICK_REACTIONS = CHAT_REACTION_PACK.filter((r) => r.quick);

/** @deprecated Use CHAT_QUICK_REACTIONS — kept for imports that expect emoji strings only. */
export const CHAT_QUICK_REACTION_EMOJIS = CHAT_QUICK_REACTIONS.map((r) => r.emoji);

export type ChatQuickReactionEmoji = (typeof CHAT_QUICK_REACTION_EMOJIS)[number];

const byEmoji = new Map(CHAT_REACTION_PACK.map((r) => [r.emoji, r]));
const byId = new Map(CHAT_REACTION_PACK.map((r) => [r.id, r]));

export function chatReactionForEmoji(emoji: string | null | undefined): ChatReactionDef | null {
  if (!emoji) return null;
  return byEmoji.get(emoji) ?? null;
}

export function chatReactionForId(id: ChatReactionId): ChatReactionDef {
  return byId.get(id)!;
}
