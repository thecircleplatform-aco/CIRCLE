import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import {
  applyWebUpdateReload,
  getWebUpdateSnapshot,
  subscribeWebUpdates,
  type UpdateSnapshot,
} from '../../lib/web/updateManager';
import { brand, radius, spacing, typography } from '../../src/shared/theme/tokens';

/** Web PWA update toast + optional reload — replaces Alert-only flow. */
export default function UpdateManager() {
  const [snap, setSnap] = useState<UpdateSnapshot>(() =>
    Platform.OS === 'web' ? getWebUpdateSnapshot() : { phase: 'idle', message: '', progress: 0, canReload: false }
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return subscribeWebUpdates(setSnap);
  }, []);

  if (Platform.OS !== 'web' || snap.phase === 'idle' || snap.phase === 'checking') {
    return null;
  }

  const showBar = snap.phase === 'installing' || snap.phase === 'available' || snap.phase === 'ready';

  if (!showBar) return null;

  return (
    <Animated.View entering={FadeInDown.duration(280)} exiting={FadeOutDown.duration(200)} style={styles.host}>
      <View style={styles.card}>
        <Text style={styles.title}>
          {snap.phase === 'available' ? 'Update available' : snap.phase === 'installing' ? 'Updating Circle' : 'Circle'}
        </Text>
        <Text style={styles.body}>
          {snap.message || 'A smoother Circle experience is ready.'}
        </Text>
        {snap.phase === 'installing' ? (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(snap.progress * 100)}%` }]} />
          </View>
        ) : null}
        {snap.canReload ? (
          <Pressable style={styles.btn} onPress={() => applyWebUpdateReload()}>
            <Text style={styles.btnLabel}>Update now</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing['2xl'],
    zIndex: 10000,
    ...(Platform.OS === 'web'
      ? { paddingBottom: 'max(16px, env(safe-area-inset-bottom))' as unknown as number }
      : {}),
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.25)',
  },
  title: {
    color: brand.white,
    fontSize: typography.fontSize.lg,
    fontWeight: typography.fontWeight.bold,
  },
  body: {
    marginTop: spacing.sm,
    color: brand.splashMuted,
    fontSize: typography.fontSize.sm,
    lineHeight: 20,
  },
  progressTrack: {
    marginTop: spacing.md,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(34, 158, 217, 0.15)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: brand.blue,
    borderRadius: radius.full,
  },
  btn: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    backgroundColor: brand.blue,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  btnLabel: {
    color: '#fff',
    fontWeight: typography.fontWeight.semibold,
    fontSize: typography.fontSize.sm,
  },
});
