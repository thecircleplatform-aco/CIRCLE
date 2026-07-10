import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import { miniCircleAvatarEmoji } from '../../lib/miniCircleAvatars';

export const STUDIO_HERO_EMOJI_ANIM_INTERVAL_MS = 60 * 1000;
export const STUDIO_HERO_EMOJI_ANIM_PLAY_MS = 2600;

type Props = {
  size?: number;
};

/** Welcome hero — animated Noto emoji only (no avatar disk). Replays every minute or on hover (web). */
export function StudioHeroEmoji({ size = 56 }: Props) {
  const emoji = miniCircleAvatarEmoji('circle_studio') ?? '🛠️';
  const [animated, setAnimated] = useState(true);
  const playTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const playOnce = useCallback(() => {
    if (playTimerRef.current) clearTimeout(playTimerRef.current);
    setAnimated(true);
    playTimerRef.current = setTimeout(() => {
      setAnimated(false);
      playTimerRef.current = undefined;
    }, STUDIO_HERO_EMOJI_ANIM_PLAY_MS);
  }, []);

  useEffect(() => {
    playOnce();
    const interval = setInterval(playOnce, STUDIO_HERO_EMOJI_ANIM_INTERVAL_MS);
    return () => {
      clearInterval(interval);
      if (playTimerRef.current) clearTimeout(playTimerRef.current);
    };
  }, [playOnce]);

  return (
    <Pressable
      accessibilityRole="image"
      accessibilityLabel="Circle Studio"
      onHoverIn={Platform.OS === 'web' ? playOnce : undefined}
      style={styles.hit}
    >
      <AnimatedNotoEmoji emoji={emoji} size={size} compact animated={animated} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
