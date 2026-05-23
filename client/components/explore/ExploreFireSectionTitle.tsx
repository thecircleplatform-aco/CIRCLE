import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { mobileWebCompositorSafe, preferSimpleExploreMotion } from '../../lib/webVisualSafe';
import { Flame, Sparkles } from 'lucide-react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const FIRE_ORANGE = '#f97316';
const FIRE_AMBER = '#fb923c';
const FIRE_BLUE = '#38bdf8';
const FIRE_INDIGO = '#6366f1';

type Props = {
  title: string;
  textColor: string;
};

function ExploreFireSectionTitleStatic({ title, textColor }: Props) {
  return (
    <View style={styles.row}>
      <Flame size={14} color={FIRE_ORANGE} fill={FIRE_AMBER} strokeWidth={2} />
      <Sparkles size={14} color={FIRE_INDIGO} strokeWidth={2.3} />
      <Text
        style={[
          styles.title,
          { color: textColor },
          Platform.OS === 'android' ? { includeFontPadding: false } : null,
        ]}
      >
        {title}
      </Text>
      <Flame size={14} color={FIRE_BLUE} fill={FIRE_BLUE} strokeWidth={2} />
    </View>
  );
}

function ExploreFireSectionTitleAnimated({ title, textColor }: Props) {
  const compositorSafe = mobileWebCompositorSafe();
  const flame = useSharedValue(0);
  const blink = useSharedValue(1);

  useEffect(() => {
    flame.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900 }),
        withTiming(0, { duration: 900 })
      ),
      -1,
      true
    );
    blink.value = withRepeat(
      withSequence(
        withTiming(0.72, { duration: 420 }),
        withTiming(1, { duration: 420 })
      ),
      -1,
      true
    );
  }, [blink, flame]);

  const titleStyle = useAnimatedStyle(() => {
    const warm = flame.value;
    if (compositorSafe) {
      return { opacity: 0.88 + warm * 0.12 };
    }
    return {
      opacity: blink.value,
      textShadowColor: interpolateColor(warm, [0, 1], [FIRE_BLUE, FIRE_ORANGE]),
      textShadowRadius: interpolate(warm, [0, 1], [4, 14]),
      textShadowOffset: { width: 0, height: 0 },
    };
  });

  const leftFlameStyle = useAnimatedStyle(() => ({
    opacity: 0.55 + flame.value * 0.45,
    transform: [{ scale: 0.92 + flame.value * 0.14 }],
  }));

  const rightFlameStyle = useAnimatedStyle(() => ({
    opacity: 0.45 + (1 - flame.value) * 0.5,
    transform: [{ scale: 0.9 + (1 - flame.value) * 0.12 }],
  }));

  const warmFlameColor = FIRE_ORANGE;
  const coolFlameColor = FIRE_BLUE;

  return (
    <View style={styles.row}>
      <Animated.View style={leftFlameStyle}>
        <Flame size={14} color={warmFlameColor} fill={FIRE_AMBER} strokeWidth={2} />
      </Animated.View>
      <Sparkles size={14} color={FIRE_INDIGO} strokeWidth={2.3} />
      <Animated.Text
        style={[
          styles.title,
          { color: textColor },
          titleStyle,
          Platform.OS === 'android' ? { includeFontPadding: false } : null,
        ]}
      >
        {title}
      </Animated.Text>
      <Animated.View style={rightFlameStyle}>
        <Flame size={14} color={coolFlameColor} fill={FIRE_BLUE} strokeWidth={2} />
      </Animated.View>
    </View>
  );
}

export default function ExploreFireSectionTitle(props: Props) {
  if (preferSimpleExploreMotion() || mobileWebCompositorSafe()) {
    return <ExploreFireSectionTitleStatic {...props} />;
  }
  return <ExploreFireSectionTitleAnimated {...props} />;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.28,
  },
});
