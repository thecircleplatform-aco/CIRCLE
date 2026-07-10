import React, { memo, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';
import { prefetchEmojisFromTexts } from '../../lib/notoEmojiDeviceCache';
import {
  groupMessageReactions,
  type ChatReactionEntry,
} from '../../lib/chatReactions';
import type { BubbleSide } from '../../src/chat-kit/popover/messagePopoverLayout';

type Props = {
  entries: ChatReactionEntry[] | undefined;
  side: BubbleSide;
  darkMode?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

/** Telegram-style reaction pill hugging the bubble corner (not inline inside the bubble). */
function MessageReactionCornerBadgeInner({
  entries,
  side,
  darkMode = false,
  onPress,
  onLongPress,
}: Props) {
  const groups = groupMessageReactions(entries);
  const primary = groups[0];

  useEffect(() => {
    if (!groups.length) return;
    prefetchEmojisFromTexts(
      groups.map((g) => g.emoji),
      Math.min(groups.length, 2)
    );
  }, [entries]);

  if (!primary) return null;

  const secondary = groups[1];
  const totalCount = groups.reduce((sum, g) => sum + g.count, 0);

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${totalCount} reactions`}
      style={({ pressed }) => [
        styles.badge,
        side === 'outgoing' ? styles.outgoing : styles.incoming,
        darkMode && styles.badgeDark,
        pressed && styles.badgePressed,
      ]}
    >
      <AnimatedNotoEmoji emoji={primary.emoji} size={16} inline animated={Platform.OS !== 'android'} />
      {secondary ? (
        <AnimatedNotoEmoji emoji={secondary.emoji} size={14} inline animated={Platform.OS !== 'android'} />
      ) : null}
      {totalCount > 1 ? (
        <Text style={[styles.count, darkMode && styles.countDark]}>{totalCount}</Text>
      ) : null}
    </Pressable>
  );
}

export const MessageReactionCornerBadge = memo(MessageReactionCornerBadgeInner);

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 34,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    zIndex: 6,
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.12)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        }
      : {
          shadowColor: '#0f172a',
          shadowOpacity: 0.14,
          shadowRadius: 6,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }),
  },
  badgeDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderColor: 'rgba(51, 65, 85, 0.85)',
  },
  incoming: {
    right: -4,
    bottom: -8,
  },
  outgoing: {
    right: -4,
    bottom: -8,
  },
  badgePressed: {
    opacity: 0.82,
    transform: [{ scale: 0.94 }],
  },
  count: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginLeft: 1,
  },
  countDark: {
    color: '#cbd5e1',
  },
});
