import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, useColorScheme, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import CircleLogo from './CircleLogo';

/** Pure white / black canvas so the vector mark reads clearly (no tinted gray or raster black box). */
const BG_LIGHT = '#ffffff';
const BG_DARK = '#000000';

/** Inner splash content; parent mounts inside `Animated.View` with entering/exiting. */
export default function AppBootOverlay() {
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();

  const version =
    Constants.expoConfig?.version ||
    (Constants as unknown as { nativeAppVersion?: string }).nativeAppVersion ||
    '1.5.1';

  const dark = scheme === 'dark';
  const bg = dark ? BG_DARK : BG_LIGHT;
  const titleColor = dark ? '#ffffff' : '#0f172a';
  const footerMuted = dark ? '#94a3b8' : '#64748b';
  const ringColor = dark ? '#ffffff' : '#229ED9';

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 12 : 16) + 8;

  return (
    <View style={[styles.wrap, { backgroundColor: bg }]} pointerEvents="auto">
      <View style={styles.centerBlock}>
        <CircleLogo size={112} stroke={ringColor} />
        <Text style={[styles.name, { color: titleColor }]}>Circle</Text>
        <View style={styles.spinnerWrap}>
          <ActivityIndicator color={ringColor} size="small" />
        </View>
      </View>
      <View style={[styles.footer, { paddingBottom: bottomPad }]}>
        <Text style={[styles.footerVer, { color: footerMuted }]}>v{version}</Text>
        <Text style={[styles.footerPowered, { color: footerMuted }]}>Powered by ACO</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
  centerBlock: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    marginTop: 14,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  spinnerWrap: {
    marginTop: 28,
    height: 28,
    justifyContent: 'center',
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
    letterSpacing: 0.4,
  },
});
