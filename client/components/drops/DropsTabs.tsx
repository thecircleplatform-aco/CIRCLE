import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { navSelectionHaptic } from '../../lib/haptics';
import type { DropFeedMode } from '../../lib/dropsApi';

type Props = {
  mode: DropFeedMode;
  onChange: (next: DropFeedMode) => void;
};

const TABS: { id: DropFeedMode; label: string }[] = [
  { id: 'for_you', label: 'For You' },
  { id: 'circling', label: 'Circling' },
  { id: 'latest', label: 'Latest' },
  { id: 'trending', label: 'Trending' },
];

export default function DropsTabs({ mode, onChange }: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={[styles.track, { backgroundColor: theme.segmentTrack }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {TABS.map((t) => {
          const active = t.id === mode || (t.id === 'circling' && mode === 'following');
          return (
            <Pressable
              key={t.id}
              style={({ pressed }) => [
                styles.tab,
                {
                  borderColor: active ? 'transparent' : 'transparent',
                  backgroundColor: active ? theme.accent : 'transparent',
                },
                pressed && styles.tabPressed,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${t.label} feed`}
              onPress={() => {
                navSelectionHaptic();
                onChange(t.id);
              }}
            >
              <Text
                style={[
                  styles.label,
                  { color: active ? theme.accentFg : theme.segmentLabel, fontWeight: active ? '800' : '600' },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: 999,
    padding: 4,
    marginTop: 10,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 4,
    paddingRight: 4,
    alignItems: 'center',
  },
  tab: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  tabPressed: { opacity: 0.85 },
  label: { fontSize: 13 },
});
