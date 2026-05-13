import { ImagePlus, Smile } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type ChatAttachSheetProps = {
  darkMode?: boolean;
  onOpenSmiley: () => void;
  onOpenMedia: () => void;
};

/** Same chrome as `ChatComposerAccessoryPanel` (flat top, bottom radii) so it reads as the “typing keyboard” strip. */
export function ChatAttachSheet({ darkMode = false, onOpenSmiley, onOpenMedia }: ChatAttachSheetProps) {
  const palette = useMemo(
    () => ({
      bg: darkMode ? '#1c1c1e' : '#f1f5f9',
      border: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(148, 163, 184, 0.35)',
      text: darkMode ? '#f1f5f9' : '#0f172a',
      muted: darkMode ? '#94a3b8' : '#64748b',
      rowPressed: darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(226, 232, 240, 0.65)',
      icon: darkMode ? '#cbd5e1' : '#475569',
    }),
    [darkMode]
  );

  return (
    <View style={[styles.wrap, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <View style={styles.dragRail} accessibilityRole="none">
        <View style={[styles.dragRailHandle, { backgroundColor: palette.border }]} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open emoji, GIF, and sticker picker"
        onPress={onOpenSmiley}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.rowPressed }]}
      >
        <Smile color={palette.icon} size={22} strokeWidth={2} />
        <View style={styles.textCol}>
          <Text style={[styles.title, { color: palette.text }]}>Stickers & emoji</Text>
          <Text style={[styles.sub, { color: palette.muted }]}>GIFs, stickers, Eddie panel</Text>
        </View>
      </Pressable>
      <View style={[styles.divider, { backgroundColor: palette.border }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add photo or video"
        onPress={onOpenMedia}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: palette.rowPressed }]}
      >
        <ImagePlus color={palette.icon} size={22} strokeWidth={2} />
        <View style={styles.textCol}>
          <Text style={[styles.title, { color: palette.text }]}>Photos & videos</Text>
          <Text style={[styles.sub, { color: palette.muted }]}>Gallery or camera</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    overflow: 'hidden',
  },
  dragRail: {
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragRailHandle: {
    width: 42,
    height: 4,
    borderRadius: 999,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  sub: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
});
