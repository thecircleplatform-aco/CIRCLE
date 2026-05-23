import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';

import CircleInfoScreen from '../screens/CircleInfoScreen';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { getProfileCinematicUi } from '../lib/profileModalTheme';
import type { CircleInfoPreview } from '../lib/circleInfoPreview';

type Props = {
  visible: boolean;
  circleSlug: string | null;
  initialPreview?: CircleInfoPreview | null;
  onClose: () => void;
  onOpenCircle?: (circleIdOrSlug: string) => void;
};

/**
 * Full-screen circle profile — mirrors {@link UserProfileModal} for Explore tab.
 */
export function CircleProfileModal({
  visible,
  circleSlug,
  initialPreview = null,
  onClose,
  onOpenCircle,
}: Props) {
  const { theme } = useShellTheme();
  const pageBg = getProfileCinematicUi(theme.mode === 'dark').pageBg;

  if (!circleSlug) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={[styles.root, { backgroundColor: pageBg }]}>
        <CircleInfoScreen
          circleSlug={circleSlug}
          initialPreview={initialPreview}
          onClose={onClose}
          onOpenCircle={onOpenCircle}
          presentation="page"
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
  },
});
