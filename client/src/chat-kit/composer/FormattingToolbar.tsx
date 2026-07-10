import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  darkMode?: boolean;
  disabled?: boolean;
  onInsert: (wrapper: string) => void;
};

const ACTIONS = [
  { key: 'bold', label: 'B', wrapper: '*' },
  { key: 'italic', label: 'I', wrapper: '_' },
  { key: 'strike', label: 'S', wrapper: '~' },
  { key: 'mono', label: '</>', wrapper: '`' },
] as const;

export function FormattingToolbar({ darkMode = false, disabled = false, onInsert }: Props) {
  // Chat composer on mobile is plain text — no markdown insert bar (B/I/S).
  if (Platform.OS !== 'web') return null;

  return (
    <View style={[styles.row, darkMode && styles.rowDark]}>
      {ACTIONS.map((a) => (
        <Pressable
          key={a.key}
          accessibilityRole="button"
          accessibilityLabel={`Insert ${a.key} formatting`}
          disabled={disabled}
          onPress={() => onInsert(a.wrapper)}
          style={({ pressed }) => [
            styles.chip,
            darkMode && styles.chipDark,
            disabled && styles.chipDisabled,
            pressed && !disabled && styles.chipPressed,
          ]}
        >
          <Text style={[styles.chipText, darkMode && styles.chipTextDark]}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingBottom: 4,
  },
  rowDark: {},
  chip: {
    minWidth: 32,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
  chipDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  chipDisabled: {
    opacity: 0.45,
  },
  chipPressed: {
    opacity: 0.75,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  chipTextDark: {
    color: '#cbd5e1',
  },
});
