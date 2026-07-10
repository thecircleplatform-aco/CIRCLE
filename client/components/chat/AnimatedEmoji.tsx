import LottieView from 'lottie-react-native';
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { downloadLottieToCache, getCachedLottieUri } from '@/lib/emojiCacheManager';
import { lottieSourceForEmoji } from '@/lib/chatReactionLottieSources';
import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';

export type AnimatedEmojiHandle = {
  play: () => void;
  pause: () => void;
};

type Props = {
  emoji: string;
  size?: number;
  inline?: boolean;
  picker?: boolean;
  playing?: boolean;
  style?: ViewStyle;
};

/**
 * Noto PNG/GIF shows instantly; Lottie layers on top when cached (no white loading shells).
 */
export const AnimatedEmoji = React.memo(
  forwardRef<AnimatedEmojiHandle, Props>(function AnimatedEmoji(
    { emoji, size = 28, inline = false, picker = false, playing = true, style },
    ref
  ) {
    const lottieRef = useRef<LottieView>(null);
    const [lottieSource, setLottieSource] = useState<number | { uri: string } | null>(null);
    const box = inline ? Math.round(size) : Math.round(size + 6);
    const boxStyle = { width: box, height: box };

    useImperativeHandle(ref, () => ({
      play: () => lottieRef.current?.play(),
      pause: () => lottieRef.current?.pause(),
    }));

    useEffect(() => {
      let cancelled = false;
      setLottieSource(null);

      const bundled = lottieSourceForEmoji(emoji);
      if (bundled != null) {
        setLottieSource(bundled);
        return;
      }

      void (async () => {
        const cached = await getCachedLottieUri(emoji);
        if (cancelled) return;
        if (cached) {
          setLottieSource({ uri: cached });
          return;
        }
        const downloaded = await downloadLottieToCache(emoji);
        if (!cancelled && downloaded) setLottieSource({ uri: downloaded });
      })();

      return () => {
        cancelled = true;
      };
    }, [emoji]);

    useEffect(() => {
      if (!playing) lottieRef.current?.pause();
      else if (lottieSource) lottieRef.current?.play();
    }, [playing, lottieSource]);

    return (
      <View style={[styles.box, inline && styles.inline, boxStyle, style]}>
        <AnimatedNotoEmoji
          emoji={emoji}
          size={size}
          inline={inline}
          compact={!inline}
          picker={picker}
          animated={playing}
        />
        {lottieSource ? (
          <View style={styles.lottieLayer} pointerEvents="none">
            <LottieView
              ref={lottieRef}
              source={lottieSource}
              autoPlay={playing}
              loop
              style={StyleSheet.absoluteFillObject}
            />
          </View>
        ) : null}
      </View>
    );
  })
);

const styles = StyleSheet.create({
  box: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  inline: {
    alignSelf: 'center',
  },
  lottieLayer: {
    ...StyleSheet.absoluteFillObject,
  },
});
