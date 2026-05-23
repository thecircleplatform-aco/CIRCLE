import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionMs } from '../../lib/appMotion';
import { SHEET_BACKDROP } from './cardShadow';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Max height fraction of screen (0–1). */
  maxHeightRatio?: number;
  style?: StyleProp<ViewStyle>;
};

export function Sheet({ visible, onClose, children, maxHeightRatio = 0.92, style }: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(motionMs.micro)} exiting={FadeOut.duration(motionMs.micro)} style={StyleSheet.absoluteFill}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <Animated.View
          entering={SlideInDown.duration(motionMs.sheet).springify().damping(22)}
          exiting={SlideOutDown.duration(motionMs.exit)}
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderSubtle,
              paddingBottom: Math.max(insets.bottom, 12),
              maxHeight: `${Math.round(maxHeightRatio * 100)}%`,
            },
            style,
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.borderSubtle }]} />
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: SHEET_BACKDROP },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingHorizontal: 16,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 -8px 32px rgba(2, 6, 23, 0.14)' }
      : {
          shadowColor: '#020617',
          shadowOpacity: 0.16,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -4 },
          elevation: 16,
        }),
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 10,
  },
});
