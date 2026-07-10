import React from 'react';
import { Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  CIRCLE_BOOT_BG,
  CIRCLE_BOOT_MUTED,
  CIRCLE_BOOT_RING,
  CIRCLE_BOOT_TITLE,
} from '../lib/circleBootTheme';
import BootProgressBar from './web/splash/BootProgressBar';
import PulsingCircleLogo from './web/splash/PulsingCircleLogo';

export type CircleBootSplashMode = 'light' | 'dark';

type Props = {
  mode?: CircleBootSplashMode;
  /** Web reconnect / offline copy only — not shown on native. */
  statusText?: string;
  showVersion?: boolean;
  /** Indeterminate bar — web boot shell only; hidden on native. */
  showProgress?: boolean;
};

export { CIRCLE_BOOT_BG };

/** Device-style boot canvas: logo, app name, footer “Powered by ACO”. */
export default function CircleBootSplash({
  mode: modeProp,
  statusText,
  showVersion = Platform.OS !== 'web',
  showProgress = Platform.OS === 'web',
}: Props) {
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const mode: CircleBootSplashMode = modeProp ?? (scheme === 'light' ? 'light' : 'dark');
  const isNative = Platform.OS !== 'web';
  const webStatus = !isNative ? statusText : undefined;

  const version =
    Constants.expoConfig?.version ||
    (Constants as { nativeAppVersion?: string }).nativeAppVersion ||
    '2.0.0';

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 12 : 20) + 10;

  return (
    <View
      style={[styles.wrap, { backgroundColor: CIRCLE_BOOT_BG[mode] }]}
      accessibilityRole={showProgress ? 'progressbar' : undefined}
      accessibilityLabel={webStatus ?? 'Loading Circle'}
    >
      <View style={[styles.center, { paddingTop: insets.top + 24 }]}>
        <Animated.View entering={FadeIn.duration(520)}>
          <PulsingCircleLogo size={132} stroke={CIRCLE_BOOT_RING[mode]} mode={mode} />
        </Animated.View>
        <Animated.Text
          entering={FadeInDown.duration(480).delay(120)}
          style={[styles.title, { color: CIRCLE_BOOT_TITLE[mode] }]}
        >
          Circle
        </Animated.Text>
        {webStatus ? (
          <Animated.Text
            key={webStatus}
            entering={FadeIn.duration(220)}
            style={[styles.status, { color: CIRCLE_BOOT_MUTED[mode] }]}
            numberOfLines={2}
          >
            {webStatus}
          </Animated.Text>
        ) : null}
        {showProgress ? (
          <Animated.View
            entering={FadeIn.duration(400).delay(280)}
            style={[styles.progressWrap, webStatus ? styles.progressBelowStatus : null]}
          >
            <BootProgressBar colorMode={mode} width={200} />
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
  progressWrap: {
    marginTop: 8,
    width: '100%',
    maxWidth: 200,
    alignItems: 'center',
  },
  progressBelowStatus: {
    marginTop: 0,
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
