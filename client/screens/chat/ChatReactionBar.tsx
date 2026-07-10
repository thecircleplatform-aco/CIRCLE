import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AnimatedReactionEmoji } from '../../components/chat/AnimatedReactionEmoji';
import { CHAT_REACTION_PACK } from '../../lib/chatReactionPack';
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
        <AnimatedReactionEmoji emoji={emoji} size={24} />
      </Pressable>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.quickScroll}
        contentContainerStyle={[
          styles.quickBar,
          { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
        ]}
      >
        {CHAT_REACTION_PACK.filter((r) => r.quick).map((reaction) => (
          <Pressable
            key={reaction.id}
            onPress={() => onPick(reaction.emoji)}
            style={({ pressed }) => [styles.quickBtn, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={`React ${reaction.label}`}
          >
            <AnimatedReactionEmoji reaction={reaction} size={26} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1, marginBottom: 2, maxWidth: '100%' },
  rowIncoming: { alignSelf: 'flex-start', marginLeft: 2 },
  rowOutgoing: { alignSelf: 'flex-end', justifyContent: 'flex-end', marginRight: 2 },
  pill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 2,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickScroll: {
    flexGrow: 0,
    flexShrink: 1,
    maxWidth: '78%',
  },
  quickBar: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 2,
    alignItems: 'center',
  },
  quickBtn: { paddingHorizontal: 2, paddingVertical: 2, minWidth: 30, alignItems: 'center' },
});
