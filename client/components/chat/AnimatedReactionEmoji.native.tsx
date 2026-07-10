import LottieView from 'lottie-react-native';
import React from 'react';
import { View } from 'react-native';

import type { ChatReactionDef } from '../../lib/chatReactionPack';
import { chatReactionForEmoji } from '../../lib/chatReactionPack';
import { lottieSourceForReaction } from '../../lib/chatReactionLottieSources';
import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';
import { preferStaticNotoEmojiInChat } from '../../lib/webVisualSafe';

type Props = {
  emoji?: string;
  reaction?: ChatReactionDef;
  size?: number;
  loop?: boolean;
  autoPlay?: boolean;
  /** Popover / reaction bar — Lottie + Noto GIF even when chat timeline uses static emoji. */
  forceAnimated?: boolean;
};

/** Noto 3D-style animated reaction (native Lottie). */
export function AnimatedReactionEmoji({
  emoji,
  reaction: reactionProp,
  size = 32,
  loop = true,
  autoPlay = true,
  forceAnimated = false,
}: Props) {
  const reaction = reactionProp ?? chatReactionForEmoji(emoji);
  const displayEmoji = emoji ?? reaction?.emoji ?? null;
  let source: number | null = null;
  if (reaction) {
    try {
      source = lottieSourceForReaction(reaction);
    } catch {
      source = null;
    }
  }
  const staticChat = preferStaticNotoEmojiInChat() && !forceAnimated;

  if (source && !staticChat) {
    return (
      <View style={{ width: size, height: size }}>
        <LottieView
          source={source}
          autoPlay={autoPlay}
          loop={loop}
          style={{ width: size, height: size }}
        />
      </View>
    );
  }

  if (!displayEmoji) return null;
  return (
    <AnimatedNotoEmoji
      emoji={displayEmoji}
      size={size}
      inline
      animated={forceAnimated || !preferStaticNotoEmojiInChat()}
    />
  );
}
