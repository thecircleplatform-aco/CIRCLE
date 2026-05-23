import { MoreHorizontal } from 'lucide-react-native';
import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CHAT_QUICK_REACTION_EMOJIS } from '../../lib/chatQuickReactionEmojis';
import { resolveShadow } from '../../lib/platformShadow';

const BAR_W = 296;
const BAR_H = 52;

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  darkMode?: boolean;
  currentReaction?: string | null;
  onPick: (emoji: string) => void;
  onMore: () => void;
  onClose: () => void;
};

/**
 * Telegram-style floating reaction strip shown on message long-press.
 */
export function MessageReactionBubbleBar({
  visible,
  anchorX,
  anchorY,
  darkMode = false,
  currentReaction,
  onPick,
  onMore,
  onClose,
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const left = Math.max(8, Math.min(anchorX - BAR_W / 2, winW - BAR_W - 8));
  const top = Math.max(56, Math.min(anchorY - BAR_H - 12, winH - BAR_H - 120));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss reactions" />
        <View
          style={[
            styles.bar,
            darkMode ? styles.barDark : styles.barLight,
            Platform.OS !== 'web' ? styles.barShadowNative : styles.barShadowWeb,
            { left, top, width: BAR_W },
          ]}
          pointerEvents="auto"
          accessibilityRole="toolbar"
          accessibilityLabel="Quick reactions"
        >
          {CHAT_QUICK_REACTION_EMOJIS.map((emoji) => {
            const active = currentReaction === emoji;
            return (
              <Pressable
                key={emoji}
                onPress={() => {
                  onPick(emoji);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.emojiHit,
                  active && styles.emojiHitActive,
                  pressed && styles.emojiHitPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`React with ${emoji}`}
                accessibilityState={{ selected: active }}
              >
                <Text style={styles.emoji}>{emoji}</Text>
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
            accessibilityLabel="More actions"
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
    paddingHorizontal: 6,
    borderRadius: 26,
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiHitActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.14)',
  },
  emojiHitPressed: {
    opacity: 0.75,
    transform: [{ scale: 0.94 }],
  },
  emoji: {
    fontSize: 26,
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
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
