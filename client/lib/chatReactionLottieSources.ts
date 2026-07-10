import type { ChatReactionDef } from './chatReactionPack';
import { CHAT_REACTION_PACK } from './chatReactionPack';

/** Metro static requires for bundled Noto reaction Lottie files. */
const SOURCES: Record<string, number> = {
  '2764': require('../assets/reactions/2764.json'),
  '1f525': require('../assets/reactions/1f525.json'),
  '1f602': require('../assets/reactions/1f602.json'),
  '1f44d': require('../assets/reactions/1f44d.json'),
  '1f62e': require('../assets/reactions/1f62e.json'),
  '1f64f': require('../assets/reactions/1f64f.json'),
  '1f389': require('../assets/reactions/1f389.json'),
  '1f44f': require('../assets/reactions/1f44f.json'),
  '1f914': require('../assets/reactions/1f914.json'),
  '1f62d': require('../assets/reactions/1f62d.json'),
  '1f44e': require('../assets/reactions/1f44e.json'),
  '1f92f': require('../assets/reactions/1f92f.json'),
  '1f621': require('../assets/reactions/1f621.json'),
  '1f4af': require('../assets/reactions/1f4af.json'),
  '1f440': require('../assets/reactions/1f440.json'),
  '1f970': require('../assets/reactions/1f970.json'),
  '1f91d': require('../assets/reactions/1f91d.json'),
  '2728': require('../assets/reactions/2728.json'),
  '1f494': require('../assets/reactions/1f494.json'),
  '1f929': require('../assets/reactions/1f929.json'),
};

export function lottieSourceForReaction(reaction: ChatReactionDef): number {
  const src = SOURCES[reaction.codepoint];
  if (!src) throw new Error(`Missing Lottie asset for reaction ${reaction.id}`);
  return src;
}

export function lottieSourceForEmoji(emoji: string): number | null {
  const reaction = CHAT_REACTION_PACK.find((r) => r.emoji === emoji);
  if (!reaction) return null;
  return SOURCES[reaction.codepoint] ?? null;
}
