import { MessageCircle } from 'lucide-react-native';
import React, { useCallback, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionSpringSnap } from '../../lib/appMotion';
import DiscoverPersonCard, { type DiscoverPersonCardProps } from './DiscoverPersonCard';

const MAX_DRAG = 96;
const COMMIT_THRESHOLD = 48;

export type DiscoverPersonCardSwipeableProps = DiscoverPersonCardProps & {
  onMessage: () => void;
};

export default function DiscoverPersonCardSwipeable(props: DiscoverPersonCardSwipeableProps) {
  if (Platform.OS === 'web') {
    return <DiscoverPersonCard {...props} />;
  }
  return <DiscoverPersonCardSwipeableNative {...props} />;
}

function DiscoverPersonCardSwipeableNative({
  onMessage,
  ...cardProps
}: DiscoverPersonCardSwipeableProps) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const dragX = useSharedValue(0);

  const commitMessage = useCallback(() => {
    onMessage();
  }, [onMessage]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX(-12)
        .failOffsetY([-18, 18])
        .onUpdate((e) => {
          'worklet';
          const x = Math.min(0, e.translationX);
          dragX.value = Math.max(-MAX_DRAG, x);
        })
        .onEnd((e) => {
          'worklet';
          if (e.translationX < -COMMIT_THRESHOLD) {
            runOnJS(commitMessage)();
          }
          dragX.value = withSpring(0, motionSpringSnap);
        }),
    [commitMessage, dragX]
  );

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.value }],
  }));

  const revealStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.abs(dragX.value) / 40),
  }));

  return (
    <View style={styles.wrap}>
      <Animated.View style={[styles.reveal, revealStyle]}>
        <View style={[styles.revealBtn, { backgroundColor: theme.accent }]}>
          <MessageCircle size={18} color={theme.accentFg} strokeWidth={2.2} />
          <Text style={[styles.revealLabel, { color: theme.accentFg }]}>{t('discoverUsers.message')}</Text>
        </View>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={cardStyle}>
          <DiscoverPersonCard {...cardProps} />
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
    alignSelf: 'stretch',
    width: '100%',
    ...(Platform.OS === 'web' ? { margin: 0 } : {}),
  },
  reveal: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 12,
  },
  revealBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  revealLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
});
