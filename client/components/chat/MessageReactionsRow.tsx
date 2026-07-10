import React, { memo, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';
import { AnimatedReactionEmoji } from './AnimatedReactionEmoji';
import { ReactionAvatarStack } from './ReactionAvatarStack';
import { chatReactionForEmoji } from '../../lib/chatReactionPack';
import { prefetchEmojisFromTexts } from '../../lib/notoEmojiDeviceCache';
import {
  MAX_VISIBLE_REACTION_TYPES,
  groupMessageReactions,
  type ChatReactionEntry,
} from '../../lib/chatReactions';

type Props = {
  entries: ChatReactionEntry[] | undefined;
  darkMode?: boolean;
  bubbleTone?: 'incoming' | 'outgoing';
  /** Lottie / Noto GIF on Android (popover, active bubble). */
  forceAnimated?: boolean;
  /** `counts` = Telegram footer (emoji + number); `avatars` = emoji + stacked pfps. */
  variant?: 'avatars' | 'counts';
  /** Reactions above bubble body (default) vs below. */
  placement?: 'top' | 'bottom';
  onReact: (emoji: string) => void;
  onOpenDetails: () => void;
};

/** Inline reaction pills inside the bubble: emoji + stacked pfps per type. */
function ReactionEmojiGlyph({
  emoji,
  forceAnimated,
}: {
  emoji: string;
  forceAnimated: boolean;
}) {
  const reaction = chatReactionForEmoji(emoji);
  if (forceAnimated && reaction) {
    return <AnimatedReactionEmoji reaction={reaction} emoji={emoji} size={18} forceAnimated />;
  }
  return <AnimatedNotoEmoji emoji={emoji} size={16} inline animated={forceAnimated || Platform.OS !== 'android'} />;
}

function MessageReactionsRowInner({
  entries,
  darkMode = false,
  bubbleTone = 'incoming',
  forceAnimated = false,
  variant = 'avatars',
  placement = 'top',
  onReact,
  onOpenDetails,
}: Props) {
  const groups = groupMessageReactions(entries);

  useEffect(() => {
    if (!groups.length) return;
    prefetchEmojisFromTexts(
      groups.map((g) => g.emoji),
      groups.length
    );
  }, [entries]);

  if (!groups.length) return null;

  const visible = groups.slice(0, MAX_VISIBLE_REACTION_TYPES);
  const overflow = groups.length - visible.length;
  const pillBg =
    bubbleTone === 'outgoing'
      ? darkMode
        ? 'rgba(15, 23, 42, 0.42)'
        : 'rgba(43, 82, 120, 0.35)'
      : darkMode
        ? 'rgba(15, 23, 42, 0.38)'
        : 'rgba(43, 53, 64, 0.28)';
  const pillBorder = darkMode ? 'rgba(148, 163, 184, 0.18)' : 'rgba(255, 255, 255, 0.14)';

  const countColor = darkMode ? '#7dd3fc' : '#229ed9';

  return (
    <View style={[styles.row, placement === 'top' ? styles.rowTop : styles.rowBottom]}>
      {visible.map((g) => (
        <Pressable
          key={g.emoji}
          onPress={() => onReact(g.emoji)}
          onLongPress={onOpenDetails}
          {...(Platform.OS === 'web'
            ? ({
                onContextMenu: (e: { preventDefault?: () => void }) => {
                  e.preventDefault?.();
                  onOpenDetails();
                },
              } as object)
            : {})}
          accessibilityRole="button"
          accessibilityLabel={`${g.count} reactions with ${g.emoji}`}
          style={({ pressed }) => [
            styles.pill,
            variant === 'counts' && styles.pillCounts,
            { backgroundColor: pillBg, borderColor: pillBorder },
            pressed && styles.pillPressed,
          ]}
        >
          <ReactionEmojiGlyph emoji={g.emoji} forceAnimated={forceAnimated} />
          {variant === 'counts' ? (
            <Text style={[styles.countText, { color: countColor }]}>{g.count}</Text>
          ) : (
            <ReactionAvatarStack
              users={g.users}
              size={15}
              max={3}
              borderColor={darkMode ? 'rgba(30, 41, 59, 0.9)' : 'rgba(43, 53, 64, 0.55)'}
            />
          )}
        </Pressable>
      ))}
      {overflow > 0 ? (
        <Pressable
          onPress={onOpenDetails}
          onLongPress={onOpenDetails}
          {...(Platform.OS === 'web'
            ? ({
                onContextMenu: (e: { preventDefault?: () => void }) => {
                  e.preventDefault?.();
                  onOpenDetails();
                },
              } as object)
            : {})}
          accessibilityRole="button"
          accessibilityLabel={`${overflow} more reaction types`}
          style={({ pressed }) => [
            styles.pill,
            styles.overflowPill,
            { backgroundColor: pillBg, borderColor: pillBorder },
            pressed && styles.pillPressed,
          ]}
        >
          <Text style={styles.overflowText}>+{overflow}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const MessageReactionsRow = memo(MessageReactionsRowInner);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  rowTop: {
    marginTop: 0,
    marginBottom: 5,
  },
  rowBottom: {
    marginTop: 5,
    marginBottom: 0,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingLeft: 5,
    paddingRight: 6,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillCounts: {
    paddingRight: 8,
    gap: 3,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pillPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  overflowPill: {
    paddingHorizontal: 8,
    minWidth: 28,
    justifyContent: 'center',
  },
  overflowText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
  },
});
