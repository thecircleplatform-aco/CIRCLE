import { Check, Send, X } from 'lucide-react-native';
import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { MediaClipRef } from './mediaClipTypes';
import { mediaClipIsVideo, mediaClipThumbUri } from './mediaClipTypes';

type Props = {
  items: MediaClipRef[];
  darkMode?: boolean;
  onRemove: (id: string) => void;
  onSend: () => void;
  sending?: boolean;
};

export function ChatMediaSelectionTray({
  items,
  darkMode = false,
  onRemove,
  onSend,
  sending = false,
}: Props) {
  if (items.length === 0) return null;

  const palette = darkMode
    ? { text: '#f1f5f9', muted: '#94a3b8', border: 'rgba(255,255,255,0.1)', sendBg: '#0ea5e9' }
    : { text: '#0f172a', muted: '#64748b', border: 'rgba(148,163,184,0.35)', sendBg: '#0ea5e9' };

  return (
    <View style={[styles.tray, { borderBottomColor: palette.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.trayScroll}
        keyboardShouldPersistTaps="handled"
      >
        {items.map((item) => (
          <View key={item.id} style={styles.chip}>
            <Image source={{ uri: mediaClipThumbUri(item) }} style={styles.chipImg} resizeMode="cover" />
            {mediaClipIsVideo(item) ? (
              <View style={styles.vidDot}>
                <Text style={styles.vidDotText}>▶</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove from selection"
              onPress={() => onRemove(item.id)}
              hitSlop={6}
              style={styles.chipRemove}
            >
              <X size={10} color="#fff" strokeWidth={2.8} />
            </Pressable>
          </View>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Send ${items.length} selected`}
        onPress={onSend}
        disabled={sending}
        style={({ pressed }) => [
          styles.sendBtn,
          { backgroundColor: palette.sendBg, opacity: sending || pressed ? 0.82 : 1 },
        ]}
      >
        <Send size={14} color="#fff" strokeWidth={2.4} />
        <Text style={styles.sendLabel}>{items.length}</Text>
      </Pressable>
    </View>
  );
}

type SelectOverlayProps = {
  selected: boolean;
  /** Telegram-style ring on every tile in multi-select mode. */
  showRing?: boolean;
};

export function MediaClipSelectOverlay({ selected, showRing = false }: SelectOverlayProps) {
  if (!showRing && !selected) return null;
  return (
    <View style={styles.selectOverlay} pointerEvents="none">
      <View style={[styles.selectRing, selected && styles.selectRingActive]}>
        {selected ? <Check size={11} color="#fff" strokeWidth={3} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tray: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  trayScroll: {
    alignItems: 'center',
    gap: 6,
    paddingRight: 4,
  },
  chip: {
    width: 44,
    height: 44,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  chipImg: {
    width: '100%',
    height: '100%',
  },
  vidDot: {
    position: 'absolute',
    bottom: 2,
    left: 2,
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  vidDotText: {
    color: '#fff',
    fontSize: 7,
    fontWeight: '800',
  },
  chipRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    minWidth: 52,
    justifyContent: 'center',
  },
  sendLabel: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '800',
  },
  selectOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    padding: 5,
  },
  selectRing: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.95)',
    backgroundColor: 'rgba(15,23,42,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectRingActive: {
    backgroundColor: '#229ED9',
    borderColor: '#fff',
  },
});
