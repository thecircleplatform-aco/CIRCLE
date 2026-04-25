import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  emoji: string | undefined;
  isOutgoing: boolean;
  /** Tap pill to remove your reaction (same as choosing the emoji again in the picker). */
  onClear: () => void;
};

function MessageReactionStripInner({ emoji, isOutgoing, onClear }: Props) {
  if (!emoji) return null;
  return (
    <View style={[styles.wrap, isOutgoing ? styles.wrapOutgoing : styles.wrapIncoming]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove reaction"
        onPress={onClear}
        style={({ pressed }) => [styles.pill, pressed && styles.pillPressed]}
      >
        <Text style={styles.emoji}>{emoji}</Text>
      </Pressable>
    </View>
  );
}

export const MessageReactionStrip = memo(MessageReactionStripInner);

const AVATAR_GAP = 39;

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    flexDirection: 'row',
    paddingTop: 2,
    paddingBottom: 2,
    paddingHorizontal: 2,
  },
  wrapIncoming: {
    paddingLeft: AVATAR_GAP,
    justifyContent: 'flex-start',
  },
  wrapOutgoing: {
    justifyContent: 'flex-end',
  },
  pill: {
    minWidth: 40,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillPressed: {
    opacity: 0.75,
  },
  emoji: {
    fontSize: 20,
    lineHeight: 24,
  },
});
