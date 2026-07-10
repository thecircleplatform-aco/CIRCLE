import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';

type Props = {
  emoji: string;
  size: number;
  cellW: number;
  live: boolean;
  onPick: (ch: string) => void;
};

/** Instant cached Noto PNG + GIF when visible in viewport. */
export const PickerEmojiCell = memo(function PickerEmojiCell({
  emoji,
  size,
  cellW,
  live,
  onPick,
}: Props) {
  return (
    <Pressable
      onPress={() => onPick(emoji)}
      style={({ pressed }) => [
        styles.cell,
        { width: cellW, height: cellW },
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Insert ${emoji}`}
    >
      <AnimatedNotoEmoji emoji={emoji} size={size} compact picker animated={live} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
