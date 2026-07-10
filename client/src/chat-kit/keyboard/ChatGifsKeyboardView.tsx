import { Image } from 'expo-image';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { FACE_STICKER_DEFS, type FaceStickerId } from '@/lib/faceStickers';

type Props = {
  darkMode?: boolean;
  onSendFaceSticker?: (id: FaceStickerId) => void;
};

/** Telegram-style GIF grid — bundled animated face reactions. */
export function ChatGifsKeyboardView({ darkMode = false, onSendFaceSticker }: Props) {
  const { width } = useWindowDimensions();
  const cols = width >= 400 ? 5 : 4;
  const gap = 8;
  const cellW = Math.floor((width - 16 - gap * (cols - 1)) / cols);

  const palette = useMemo(
    () => ({
      surface: darkMode ? '#1c1c1e' : '#ffffff',
      border: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(148, 163, 184, 0.22)',
      muted: darkMode ? '#94a3b8' : '#64748b',
    }),
    [darkMode]
  );

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.hint, { color: palette.muted }]}>Tap a GIF to send</Text>
      <View style={[styles.grid, { gap }]}>
        {FACE_STICKER_DEFS.map((def) => (
          <Pressable
            key={def.id}
            accessibilityRole="button"
            accessibilityLabel={`Send ${def.emoji} GIF`}
            onPress={() => onSendFaceSticker?.(def.id)}
            style={({ pressed }) => [
              styles.cell,
              {
                width: cellW,
                height: cellW,
                borderColor: palette.border,
                backgroundColor: palette.surface,
              },
              pressed && { opacity: 0.82 },
            ]}
          >
            <Image source={def.source} style={styles.gif} contentFit="contain" />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 12,
  },
  hint: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gif: {
    width: '88%',
    height: '88%',
  },
});
