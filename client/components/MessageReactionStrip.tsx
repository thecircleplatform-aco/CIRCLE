import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AnimatedReactionEmoji } from './chat/AnimatedReactionEmoji';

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
        <AnimatedReactionEmoji emoji={emoji} size={22} />
      </Pressable>
    </View>
  );
}

export const MessageReactionStrip = memo(MessageReactionStripInner);

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: -10,
    zIndex: 2,
  },
  wrapIncoming: {
    left: 14,
  },
  wrapOutgoing: {
    right: 14,
  },
  pill: {
    minWidth: 30,
    minHeight: 30,
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0, 0, 0, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  pillPressed: {
    opacity: 0.75,
  },
});
