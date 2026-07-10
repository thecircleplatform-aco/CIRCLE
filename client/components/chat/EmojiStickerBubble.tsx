import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AnimatedNotoEmoji } from '@/components/chat/AnimatedNotoEmoji';
import { CHAT_BUBBLE } from '@/lib/chatBubbleTheme';
import { preferStaticNotoEmojiInChat } from '@/lib/webVisualSafe';
import { EMOJI_STICKER_DISPLAY_PX } from '@/lib/emojiOnlyMessage';
import { MessageReceiptTicksWrap } from '@/src/chat-kit/bubbles/MessageReceiptTicks';
import type { OutgoingReceiptStatus } from '@/src/chats/utils/chatMessageMerge';

type Props = {
  emoji: string;
  time: string;
  isOutgoing: boolean;
  receiptStatus?: OutgoingReceiptStatus | null;
  darkMode?: boolean;
  /** When false, time + ticks render on the reactions meta row instead. */
  showMeta?: boolean;
};

/** Single animated emoji with sticker-style time + read ticks (no chat bubble). */
function EmojiStickerBubbleInner({
  emoji,
  time,
  isOutgoing,
  receiptStatus = null,
  darkMode = false,
  showMeta = true,
}: Props) {
  const variant = isOutgoing ? 'outgoing' : 'incoming';
  return (
    <View
      style={[
        styles.column,
        isOutgoing ? styles.columnOutgoing : styles.columnIncoming,
      ]}
    >
      <View style={styles.emojiBox}>
        <AnimatedNotoEmoji
          emoji={emoji}
          size={EMOJI_STICKER_DISPLAY_PX}
          animated={!preferStaticNotoEmojiInChat()}
          inline
        />
      </View>
      {showMeta ? (
        <View
          pointerEvents="none"
          style={[
            styles.metaRow,
            variant === 'outgoing' ? styles.metaRowOutgoing : styles.metaRowIncoming,
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.metaText,
              variant === 'outgoing' && styles.metaTextOutgoing,
            ]}
          >
            {time}
          </Text>
          {receiptStatus ? (
            <MessageReceiptTicksWrap status={receiptStatus} darkMode={darkMode} size={12} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export const EmojiStickerBubble = memo(EmojiStickerBubbleInner);

const styles = StyleSheet.create({
  column: {
    flexDirection: 'column',
    width: EMOJI_STICKER_DISPLAY_PX,
  },
  columnIncoming: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  columnOutgoing: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  emojiBox: {
    width: EMOJI_STICKER_DISPLAY_PX,
    height: EMOJI_STICKER_DISPLAY_PX,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    marginTop: 1,
    gap: 3,
    minHeight: 12,
  },
  metaRowIncoming: {
    justifyContent: 'flex-start',
  },
  metaRowOutgoing: {
    justifyContent: 'flex-end',
  },
  metaText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '500',
    color: CHAT_BUBBLE.metaIncoming,
    letterSpacing: 0.02,
    fontVariant: ['tabular-nums'],
  },
  metaTextOutgoing: {
    color: CHAT_BUBBLE.metaOutgoing,
  },
});
