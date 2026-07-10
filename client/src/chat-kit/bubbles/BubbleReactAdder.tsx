import { SmilePlus } from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { BubbleSide } from '../popover/messagePopoverLayout';

type Props = {
  side: BubbleSide;
  darkMode?: boolean;
  onPress: () => void;
  /** `icon` — compact circle for hover rail; `chip` — pill below bubble on mobile. */
  variant?: 'icon' | 'chip';
};

/** Tap to open reactions + actions near the bubble. */
export function BubbleReactAdder({
  side,
  darkMode = false,
  onPress,
  variant = 'chip',
}: Props) {
  if (variant === 'icon') {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Add reaction or open message options"
        style={({ pressed, hovered }) => [
          styles.iconBtn,
          darkMode && styles.iconBtnDark,
          (pressed || (Platform.OS === 'web' && hovered)) && styles.iconBtnActive,
        ]}
      >
        <SmilePlus size={12} color={darkMode ? '#cbd5e1' : '#64748b'} strokeWidth={2.4} />
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add reaction or open message options"
      style={({ pressed }) => [
        styles.chip,
        side === 'outgoing' ? styles.chipOutgoing : styles.chipIncoming,
        darkMode && styles.chipDark,
        pressed && styles.chipPressed,
      ]}
    >
      <SmilePlus size={14} color={darkMode ? '#94a3b8' : '#64748b'} strokeWidth={2.2} />
      <Text style={[styles.label, darkMode && styles.labelDark]}>React</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    ...(Platform.OS === 'web'
      ? ({
          cursor: 'pointer',
          boxShadow: '0 1px 4px rgba(0, 0, 0, 0.12)',
        } as object)
      : null),
  },
  iconBtnDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.96)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  iconBtnActive: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    marginTop: 2,
  },
  chipDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.92)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  chipIncoming: {
    alignSelf: 'flex-start',
    marginLeft: 2,
  },
  chipOutgoing: {
    alignSelf: 'flex-end',
    marginRight: 2,
  },
  chipPressed: {
    opacity: 0.78,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
  },
  labelDark: {
    color: '#94a3b8',
  },
});
