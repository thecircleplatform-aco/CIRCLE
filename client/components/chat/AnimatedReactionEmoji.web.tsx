import lottie from 'lottie-web';
import React, { useEffect, useMemo, useRef } from 'react';
import { View } from 'react-native';
import { unstable_createElement as createElement } from 'react-native-web';

import type { ChatReactionDef } from '../../lib/chatReactionPack';
import { chatReactionForEmoji } from '../../lib/chatReactionPack';
import { lottieSourceForReaction } from '../../lib/chatReactionLottieSources';
import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';

type Props = {
  emoji?: string;
  reaction?: ChatReactionDef;
  size?: number;
  loop?: boolean;
  autoPlay?: boolean;
  forceAnimated?: boolean;
};

/** Noto 3D-style animated reaction (web Lottie). */
export function AnimatedReactionEmoji({
  emoji,
  reaction: reactionProp,
  size = 32,
  loop = true,
  autoPlay = true,
  forceAnimated = false,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<ReturnType<typeof lottie.loadAnimation> | null>(null);
  const reaction = reactionProp ?? chatReactionForEmoji(emoji);
  const displayEmoji = emoji ?? reaction?.emoji ?? null;
  const animationData = useMemo(() => {
    if (!reaction) return null;
    try {
      return lottieSourceForReaction(reaction);
    } catch {
      return null;
    }
  }, [reaction]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !animationData) return;
    animRef.current?.destroy();
    animRef.current = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop,
      autoplay: autoPlay,
      animationData: animationData as object,
    });
    return () => {
      animRef.current?.destroy();
      animRef.current = null;
    };
  }, [animationData, loop, autoPlay]);

  if (!reaction || !animationData) {
    if (!displayEmoji) return null;
    return <AnimatedNotoEmoji emoji={displayEmoji} size={size} inline animated={forceAnimated || true} />;
  }

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {createElement('div', {
        ref: containerRef,
        style: { width: size, height: size, lineHeight: 0 },
      })}
    </View>
  );
}
