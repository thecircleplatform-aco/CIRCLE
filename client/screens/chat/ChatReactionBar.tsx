import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CHAT_QUICK_REACTION_EMOJIS } from '../../lib/chatQuickReactionEmojis';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  emoji: string | null | undefined;
  onPick: (emoji: string) => void;
  onClear: () => void;
  align: 'incoming' | 'outgoing';
};

/** Compact reaction pill row below a message (local state). */
export function ChatReactionBar({ emoji, onPick, onClear, align }: Props) {
  const { theme } = useShellTheme();
  if (!emoji) return null;

  return (
    <View style={[styles.row, align === 'outgoing' ? styles.rowOutgoing : styles.rowIncoming]}>
      <Pressable
        onPress={onClear}
        style={[styles.pill, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
        accessibilityRole="button"
        accessibilityLabel="Remove reaction"
      >
        <Text style={styles.emoji}>{emoji}</Text>
      </Pressable>
      <View style={[styles.quickBar, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
        {CHAT_QUICK_REACTION_EMOJIS.map((e) => (
          <Pressable
            key={e}
            onPress={() => onPick(e)}
            style={({ pressed }) => [styles.quickBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={`React ${e}`}
          >
            <Text style={styles.quickEmoji}>{e}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, marginBottom: 2 },
  rowIncoming: { marginLeft: 39 },
  rowOutgoing: { justifyContent: 'flex-end', marginRight: 4 },
  pill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 3,
    minHeight: 28,
    justifyContent: 'center',
  },
  emoji: { fontSize: 15 },
  quickBar: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 2,
  },
  quickBtn: { paddingHorizontal: 4, paddingVertical: 2, minWidth: 28, alignItems: 'center' },
  quickEmoji: { fontSize: 16 },
});
