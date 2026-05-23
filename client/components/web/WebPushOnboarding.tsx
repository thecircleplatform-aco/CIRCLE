import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import {
  registerWebPushSubscription,
  saveWebPushPrefs,
  shouldShowWebPushOnboarding,
} from '../../lib/web/pushNotificationService';
import { brand, radius, spacing, typography } from '../../src/shared/theme/tokens';

type Props = {
  accessToken: string | null;
  onDismiss: () => void;
};

/** Gentle permission onboarding for web push (chat, calls, circles). */
export default function WebPushOnboarding({ accessToken, onDismiss }: Props) {
  const [visible, setVisible] = useState(() => shouldShowWebPushOnboarding() && !!accessToken);

  if (Platform.OS !== 'web' || !visible || !accessToken) return null;

  const dismiss = () => {
    saveWebPushPrefs({ permissionAsked: true });
    setVisible(false);
    onDismiss();
  };

  const enable = async () => {
    await registerWebPushSubscription(accessToken);
    dismiss();
  };

  return (
    <Animated.View entering={FadeIn.duration(260)} exiting={FadeOut.duration(200)} style={styles.host}>
      <View style={styles.card}>
        <Text style={styles.title}>Stay in the loop</Text>
        <Text style={styles.body}>
          Get native-style alerts for messages, mentions, circles, and calls — even when Circle is in the background.
        </Text>
        <View style={styles.actions}>
          <Pressable style={styles.secondary} onPress={dismiss}>
            <Text style={styles.secondaryLabel}>Not now</Text>
          </Pressable>
          <Pressable style={styles.primary} onPress={() => void enable()}>
            <Text style={styles.primaryLabel}>Enable notifications</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: spacing['2xl'],
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 9998,
    ...(Platform.OS === 'web'
      ? { paddingTop: 'max(12px, env(safe-area-inset-top))' as unknown as number }
      : {}),
  },
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.22)',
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
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  primary: {
    backgroundColor: brand.blue,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  primaryLabel: {
    color: '#fff',
    fontWeight: typography.fontWeight.semibold,
    fontSize: typography.fontSize.sm,
  },
  secondary: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  secondaryLabel: {
    color: brand.splashMuted,
    fontWeight: typography.fontWeight.medium,
    fontSize: typography.fontSize.sm,
  },
});
