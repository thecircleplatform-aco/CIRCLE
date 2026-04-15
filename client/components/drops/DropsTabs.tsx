import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DropFeedMode } from '../../lib/dropsApi';

type Props = {
  mode: DropFeedMode;
  onChange: (next: DropFeedMode) => void;
};

const TABS: { id: DropFeedMode; label: string }[] = [
  { id: 'for_you', label: 'For You' },
  { id: 'following', label: 'Following' },
  { id: 'latest', label: 'Latest' },
];

export default function DropsTabs({ mode, onChange }: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={styles.row}>
      {TABS.map((t) => {
        const active = t.id === mode;
        return (
          <Pressable
            key={t.id}
            style={({ pressed }) => [
              styles.tab,
              {
                borderColor: active ? theme.dropsTabBorderActive : theme.dropsTabBorder,
                backgroundColor: active ? theme.dropsTabActiveBg : theme.dropsTabInactiveBg,
              },
              pressed && styles.tabPressed,
            ]}
            onPress={() => onChange(t.id)}
          >
            <Text style={[styles.label, { color: active ? theme.dropsTabTextActive : theme.dropsTabText }]}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    marginBottom: 10,
  },
  tab: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabPressed: { opacity: 0.75 },
  label: { fontSize: 13, fontWeight: '700' },
});
