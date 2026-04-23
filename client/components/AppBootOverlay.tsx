import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';

const BG = '#0f172a';

export default function AppBootOverlay() {
  if (Platform.OS === 'web') return null;
  const version =
    Constants.expoConfig?.version ||
    (Constants as unknown as { nativeAppVersion?: string }).nativeAppVersion ||
    '1.5.1';
  return (
    <View style={styles.wrap} pointerEvents="auto">
      <Image source={require('../assets/icon.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="Circle" />
      <Text style={styles.name}>Circle</Text>
      <Text style={styles.ver}>v{version}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: BG,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  logo: {
    width: 112,
    height: 112,
    marginBottom: 14,
  },
  name: {
    color: '#e2e8f0',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  ver: {
    marginTop: 10,
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '500',
  },
});
