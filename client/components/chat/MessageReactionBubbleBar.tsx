import { MoreHorizontal } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { AnimatedReactionEmoji } from './AnimatedReactionEmoji';
import { CHAT_QUICK_REACTIONS } from '../../lib/chatReactionPack';
import { resolveShadow } from '../../lib/platformShadow';
import {
  layoutReactionBarNearBubble,
  type BubbleAnchorRect,
  type BubbleSide,
} from '../../src/chat-kit/popover/messagePopoverLayout';

const REACTION_SIZE = 28;
const REACTION_HIT = 34;
const MORE_HIT = 40;
const BAR_H = 54;
const BAR_PAD_H = 8;

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  /** When set, positions the bar beside/above the measured bubble (preferred). */
  bubbleRect?: BubbleAnchorRect | null;
  bubbleSide?: BubbleSide;
  darkMode?: boolean;
  currentReaction?: string | null;
  onPick: (emoji: string) => void;
  onMore: () => void;
  onClose: () => void;
};

/**
 * Floating quick-reaction strip on message tap / long-press — clamped to stay on screen.
 */
export function MessageReactionBubbleBar({
  visible,
  anchorX,
  anchorY,
  bubbleRect,
  bubbleSide = 'incoming',
  darkMode = false,
  currentReaction,
  onPick,
  onMore,
  onClose,
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();

  const barWidth = useMemo(
    () =>
      BAR_PAD_H * 2 +
      CHAT_QUICK_REACTIONS.length * REACTION_HIT +
      12 +
      MORE_HIT,
    []
  );

  const position = useMemo(() => {
    if (bubbleRect && bubbleRect.width > 0 && bubbleRect.height > 0) {
      return layoutReactionBarNearBubble(bubbleRect, winW, winH);
    }
    const left = Math.max(8, Math.min(anchorX - barWidth / 2, winW - barWidth - 8));
    const top = Math.max(56, Math.min(anchorY - BAR_H - 12, winH - BAR_H - 120));
    return { left, top, width: barWidth, height: BAR_H };
  }, [anchorX, anchorY, bubbleRect, winW, winH, barWidth]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss reactions" />
        <View
          style={[
            styles.bar,
            darkMode ? styles.barDark : styles.barLight,
            Platform.OS !== 'web' ? styles.barShadowNative : styles.barShadowWeb,
            {
              left: position.left,
              top: position.top,
              width: barWidth,
            },
          ]}
          pointerEvents="auto"
          accessibilityRole="toolbar"
          accessibilityLabel="Quick reactions"
        >
          {CHAT_QUICK_REACTIONS.map((reaction) => {
            const active = currentReaction === reaction.emoji;
            return (
              <Pressable
                key={reaction.id}
                onPress={() => {
                  onPick(reaction.emoji);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.emojiHit,
                  active && styles.emojiHitActive,
                  pressed && styles.emojiHitPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`React with ${reaction.label}`}
                accessibilityState={{ selected: active }}
              >
                <AnimatedReactionEmoji
                  reaction={reaction}
                  emoji={reaction.emoji}
                  size={REACTION_SIZE}
                  forceAnimated
                />
              </Pressable>
            );
          })}
          <View style={[styles.divider, darkMode && styles.dividerDark]} />
          <Pressable
            onPress={() => {
              onClose();
              onMore();
            }}
            style={({ pressed }) => [styles.moreHit, pressed && styles.emojiHitPressed]}
            accessibilityRole="button"
            accessibilityLabel="More reactions"
          >
            <MoreHorizontal size={22} color={darkMode ? '#e2e8f0' : '#334155'} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.28)',
  },
  bar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: BAR_H,
    paddingHorizontal: BAR_PAD_H,
    borderRadius: 27,
    borderWidth: StyleSheet.hairlineWidth,
  },
  barLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  barDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  barShadowWeb: {
    boxShadow: '0 8px 32px rgba(15, 23, 42, 0.18)',
  } as object,
  barShadowNative: {
    ...resolveShadow({
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
    }),
    elevation: 12,
  },
  emojiHit: {
    width: REACTION_HIT,
    height: REACTION_HIT,
    borderRadius: REACTION_HIT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiHitActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  emojiHitPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.92 }],
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
    marginHorizontal: 2,
  },
  dividerDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.28)',
  },
  moreHit: {
    width: MORE_HIT,
    height: MORE_HIT,
    borderRadius: MORE_HIT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
