import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export type MediaFilter = 'all' | 'photos' | 'videos' | 'audio';

const FILTERS: readonly { id: MediaFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Videos' },
  { id: 'audio', label: 'Audio' },
];

type Props = {
  value: MediaFilter;
  onChange: (value: MediaFilter) => void;
  darkMode?: boolean;
};

export function MediaFilterBar({ value, onChange, darkMode = false }: Props) {
  const palette = darkMode
    ? { text: '#f1f5f9', muted: '#94a3b8', pill: 'rgba(255,255,255,0.1)', active: '#0ea5e9' }
    : { text: '#0f172a', muted: '#64748b', pill: 'rgba(15,23,42,0.06)', active: '#0ea5e9' };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      keyboardShouldPersistTaps="handled"
    >
      {FILTERS.map((f) => {
        const active = value === f.id;
        return (
          <Pressable
            key={f.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(f.id)}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: active ? palette.active : palette.pill },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={[styles.chipText, { color: active ? '#fff' : palette.text }]}>{f.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function nativeAssetMatchesFilter(
  mediaType: string | undefined,
  filter: MediaFilter
): boolean {
  if (filter === 'all') return true;
  if (filter === 'photos') return mediaType === 'photo';
  if (filter === 'videos') return mediaType === 'video';
  if (filter === 'audio') return mediaType === 'audio';
  return true;
}

export function webPickMatchesFilter(pick: { kind?: string; isVideo?: boolean; isAudio?: boolean }, filter: MediaFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'photos') return pick.kind === 'photo' || (!pick.isVideo && !pick.isAudio);
  if (filter === 'videos') return pick.kind === 'video' || Boolean(pick.isVideo);
  if (filter === 'audio') return pick.kind === 'audio' || Boolean(pick.isAudio);
  return true;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
