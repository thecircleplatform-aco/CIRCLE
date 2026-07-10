import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import FadeOvalShadow, { fadeOvalGroundColor } from '../ui/FadeOvalShadow';

import { BRAND_MASCOT_PROCESSING } from '../../lib/brandAssets';

const MASCOT_PROCESSING = BRAND_MASCOT_PROCESSING;

const MASCOT_SIZE = 120;
const SHADOW_W = 96;
const SHADOW_H = 20;

type Props = {
  message: string;
  title?: string;
};

export default function ProfileFeedEmptyState({ message, title }: Props) {
  const { theme } = useShellTheme();
  const shadowColor = useMemo(() => fadeOvalGroundColor(theme), [theme]);

  return (
    <View style={styles.wrap}>
      <View style={styles.mascotStage}>
        <FadeOvalShadow
          width={SHADOW_W}
          height={SHADOW_H}
          color={shadowColor}
          style={styles.mascotFadeShadow}
        />
        <Image
          source={MASCOT_PROCESSING}
          style={styles.mascot}
          resizeMode="contain"
          accessibilityLabel=""
        />
      </View>
      {title ? (
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      ) : null}
      <Text style={[styles.message, { color: theme.textMuted }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 32,
    minHeight: 200,
  },
  mascotStage: {
    width: MASCOT_SIZE + 8,
    height: MASCOT_SIZE + 12,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  mascotFadeShadow: {
    position: 'absolute',
    bottom: 4,
    alignSelf: 'center',
    zIndex: 0,
  },
  mascot: {
    width: MASCOT_SIZE,
    height: MASCOT_SIZE,
    zIndex: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  message: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
});
