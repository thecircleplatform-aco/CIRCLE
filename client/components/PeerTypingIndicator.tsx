import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { motionEaseStandard } from '../lib/appMotion';

const DOT = 4;
const GAP = 3;

type DotBarProps = { darkMode?: boolean };

function BouncingDot({ delay, darkMode = false }: { delay: number; darkMode?: boolean }) {
  const o = useSharedValue(0.28);
  const fill = darkMode ? '#7dd3fc' : '#229ed9';
  useEffect(() => {
    o.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 340, easing: motionEaseStandard }),
          withTiming(0.28, { duration: 360, easing: motionEaseStandard })
        ),
        -1
      )
    );
    return () => {
      cancelAnimation(o);
    };
  }, [delay, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      style={[
        styles.dot,
        { backgroundColor: fill },
        style,
      ]}
    />
  );
}

/** Wavy “…” row used in the chat canvas and in the header while the peer is typing. */
export function PeerTypingDotRow({ darkMode }: DotBarProps) {
  return (
    <View style={styles.dots} accessibilityLabel="Peer is typing" accessible>
      <BouncingDot delay={0} darkMode={darkMode} />
      <BouncingDot delay={160} darkMode={darkMode} />
      <BouncingDot delay={320} darkMode={darkMode} />
    </View>
  );
}

type PillProps = { darkMode?: boolean };

/** Floating chip above the composer, over the chat pattern. */
export function PeerTypingPill({ darkMode }: PillProps) {
  return (
    <Animated.View
      style={[
        styles.pill,
        darkMode && styles.pillDark,
      ]}
    >
      <Text
        style={[styles.pillLabel, darkMode && styles.pillLabelDark]}
        numberOfLines={1}
        accessibilityLabel="Peer is typing"
      >
        Typing
      </Text>
      <PeerTypingDotRow darkMode={darkMode} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 12,
    backgroundColor: CHAT_BUBBLE.outgoingBg,
    borderWidth: 1,
    borderColor: CHAT_BUBBLE.outgoingBorder,
    borderRadius: 18,
    maxWidth: '92%',
  },
  pillDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  pillLabel: {
    fontSize: 13,
    color: '#0c4a6e',
    fontWeight: '600',
  },
  pillLabelDark: {
    color: '#bae6fd',
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
});
