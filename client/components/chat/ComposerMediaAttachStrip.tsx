import { Plus, X } from 'lucide-react-native';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MediaClipRef } from '@/src/chat-kit/keyboard/mediaClipTypes';
import { mediaClipIsVideo, mediaClipThumbUri } from '@/src/chat-kit/keyboard/mediaClipTypes';
import { horizontalRailScrollProps } from '@/lib/webVisualSafe';

const THUMB = 72;

type Props = {
  items: MediaClipRef[];
  darkMode?: boolean;
  borderColor: string;
  addTileBg: string;
  iconColor: string;
  maxItems?: number;
  onRemove: (id: string) => void;
  /** Tap thumbnail to crop / edit before send. */
  onPressItem?: (item: MediaClipRef) => void;
  onAddMore: () => void;
};

export function ComposerMediaAttachStrip({
  items,
  darkMode = false,
  borderColor,
  addTileBg,
  iconColor,
  maxItems = 12,
  onRemove,
  onPressItem,
  onAddMore,
}: Props) {
  if (items.length === 0) return null;

  const canAddMore = items.length < maxItems;

  return (
    <View style={[styles.row, { borderBottomColor: borderColor }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scroll}
        {...horizontalRailScrollProps()}
      >
        {items.map((item) => (
          <View key={item.id} style={[styles.thumbWrap, { borderColor }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit attachment"
              onPress={() => onPressItem?.(item)}
              style={styles.thumbPress}
            >
              <Image source={{ uri: mediaClipThumbUri(item) }} style={styles.thumb} resizeMode="cover" />
            </Pressable>
            {mediaClipIsVideo(item) ? (
              <View style={styles.videoBadge} pointerEvents="none">
                <Text style={styles.videoBadgeText}>▶</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove attachment"
              onPress={() => onRemove(item.id)}
              hitSlop={8}
              style={styles.removeBtn}
            >
              <X size={12} color="#f8fafc" strokeWidth={2.8} />
            </Pressable>
          </View>
        ))}
        {canAddMore ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add more photos or videos"
            onPress={onAddMore}
            style={({ pressed }) => [
              styles.addTile,
              { borderColor, backgroundColor: addTileBg, opacity: pressed ? 0.82 : 1 },
            ]}
          >
            <Plus size={28} color={iconColor} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  scroll: {
    alignItems: 'center',
    gap: 8,
    paddingRight: 4,
  },
  thumbWrap: {
    width: THUMB,
    height: THUMB,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: '#0f172a',
  },
  thumbPress: {
    width: '100%',
    height: '100%',
  },
  thumb: {
    width: '100%',
    height: '100%',
  },
  videoBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  videoBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  removeBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
  addTile: {
    width: THUMB,
    height: THUMB,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
