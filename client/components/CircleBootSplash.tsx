import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CIRCLE_BOOT_BG,
  CIRCLE_BOOT_MUTED,
  CIRCLE_BOOT_PROGRESS_TRACK,
  CIRCLE_BOOT_RING,
  CIRCLE_BOOT_TITLE,
} from '../lib/circleBootTheme';
import PulsingCircleLogo from './web/splash/PulsingCircleLogo';

export type CircleBootSplashMode = 'light' | 'dark';

type Props = {
  mode?: CircleBootSplashMode;
  /** Optional line under the title (reconnect / offline copy). */
  statusText?: string;
  /** Show version above the powered-by line (launch overlay). */
  showVersion?: boolean;
  /** Subtle indeterminate bar under the title (native-style boot). */
  showProgress?: boolean;
};

export { CIRCLE_BOOT_BG };

/**
 * Device-style boot canvas: large logo, app name, animated chrome, footer “Powered by ACO”.
 */
export default function CircleBootSplash({
  mode: modeProp,
  statusText,
  showVersion = false,
  showProgress = true,
}: Props) {
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const mode: CircleBootSplashMode = modeProp ?? (scheme === 'light' ? 'light' : 'dark');

  const version =
    Constants.expoConfig?.version ||
    (Constants as { nativeAppVersion?: string }).nativeAppVersion ||
    '2.0.0';

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 12 : 20) + 10;
  const [trackWidth, setTrackWidth] = useState(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!showProgress) return;
    progress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      false
    );
  }, [progress, showProgress]);

  const progressFillStyle = useAnimatedStyle(() => {
    const segment = trackWidth > 0 ? trackWidth * 0.38 : 0;
    const travel = Math.max(0, trackWidth - segment);
    return {
      width: segment || 72,
      transform: [{ translateX: progress.value * travel }],
      opacity: 0.85,
    };
  });

  return (
    <View
      style={[styles.wrap, { backgroundColor: CIRCLE_BOOT_BG[mode] }]}
      accessibilityRole="progressbar"
      accessibilityLabel={statusText ?? 'Loading Circle'}
    >
      <View style={[styles.center, { paddingTop: insets.top + 24 }]}>
        <Animated.View entering={FadeIn.duration(520)}>
          <PulsingCircleLogo size={132} stroke={CIRCLE_BOOT_RING[mode]} />
        </Animated.View>
        <Animated.Text
          entering={FadeInDown.duration(480).delay(120)}
          style={[styles.title, { color: CIRCLE_BOOT_TITLE[mode] }]}
        >
          Circle
        </Animated.Text>
        {statusText ? (
          <Animated.Text
            key={statusText}
            entering={FadeIn.duration(220)}
            style={[styles.status, { color: CIRCLE_BOOT_MUTED[mode] }]}
            numberOfLines={2}
          >
            {statusText}
          </Animated.Text>
        ) : null}
        {showProgress ? (
          <Animated.View
            entering={FadeIn.duration(400).delay(280)}
            style={[styles.progressTrackWrap, statusText ? styles.progressTrackBelowStatus : null]}
          >
            <View
              style={[styles.progressTrack, { backgroundColor: CIRCLE_BOOT_PROGRESS_TRACK[mode] }]}
              onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
            >
              <Animated.View
                style={[
                  styles.progressFill,
                  { backgroundColor: CIRCLE_BOOT_RING[mode] },
                  progressFillStyle,
                ]}
              />
            </View>
          </Animated.View>
        ) : null}
      </View>
      <Animated.View
        entering={FadeIn.duration(500).delay(360)}
        style={[styles.footer, { paddingBottom: bottomPad }]}
      >
        {showVersion ? (
          <Text style={[styles.footerVer, { color: CIRCLE_BOOT_MUTED[mode] }]}>v{version}</Text>
        ) : null}
        <Text style={[styles.footerPowered, { color: CIRCLE_BOOT_MUTED[mode] }]}>Powered by ACO</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    ...StyleSheet.absoluteFillObject,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    marginTop: 20,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 0.35,
  },
  status: {
    marginTop: 10,
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 280,
    lineHeight: 21,
  },
  progressTrackWrap: {
    marginTop: 36,
    width: '100%',
    maxWidth: 200,
    alignItems: 'center',
  },
  progressTrackBelowStatus: {
    marginTop: 22,
  },
  progressTrack: {
    width: '100%',
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 2,
  },
  footer: {
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  footerVer: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerPowered: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
