import React, { memo, useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

type Props = {
  active: boolean;
  darkMode?: boolean;
  outgoing?: boolean;
  children: React.ReactNode;
};

const ACTIVE_MS = 120;
const RELEASE_MS = 150;
const easeOut = Easing.out(Easing.cubic);
const easeIn = Easing.in(Easing.cubic);

/** Subtle tagged bubble — smooth squeeze in/out when toolbox opens/closes. */
function MessagePopoverTargetGlowInner({
  active,
  outgoing = false,
  children,
}: Props) {
  const progress = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(active ? 1 : 0, {
      duration: active ? ACTIVE_MS : RELEASE_MS,
      easing: active ? easeOut : easeIn,
    });
  }, [active, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + progress.value * 0.02 },
      { scaleY: 1 - progress.value * 0.015 },
    ],
    opacity: 1 - progress.value * 0.1,
  }));

  return (
    <Animated.View
      style={[styles.wrap, outgoing && styles.wrapOutgoing, animatedStyle]}
    >
      {children}
    </Animated.View>
  );
}

export const MessagePopoverTargetGlow = memo(MessagePopoverTargetGlowInner);

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    ...(Platform.OS === 'web'
      ? ({
          transformOrigin: 'left center',
        } as object)
      : null),
  },
  wrapOutgoing: {
    alignSelf: 'flex-end',
    ...(Platform.OS === 'web'
      ? ({
          transformOrigin: 'right center',
        } as object)
      : null),
  },
});
