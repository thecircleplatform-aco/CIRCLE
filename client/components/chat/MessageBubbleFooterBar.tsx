import { Bookmark, Pencil, Shield } from 'lucide-react-native';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MessageReactionsRow } from './MessageReactionsRow';
import type { ChatReactionEntry } from '../../lib/chatReactions';
import { MessageReceiptTicksWrap } from '@/src/chat-kit/bubbles/MessageReceiptTicks';
import type { OutgoingReceiptStatus } from '@/src/chats/utils/chatMessageMerge';

type Props = {
  time: string;
  isOutgoing: boolean;
  darkMode?: boolean;
  metaIncomingColor: string;
  metaOutgoingColor: string;
  edited?: boolean;
  viewCount?: number | null;
  showViews?: boolean;
  receiptStatus?: OutgoingReceiptStatus | null;
  /** Read ticks — private / DM chats only. */
  showReceiptTicks?: boolean;
  /** Saved to Mart Saved Messages circle. */
  isSaved?: boolean;
  /** Circle admin badge — mini shield beside time in circle chats. */
  adminBadgeLabel?: string;
  reactionEntries?: ChatReactionEntry[];
  forceAnimatedReactions?: boolean;
  onReact?: (emoji: string) => void;
  onOpenReactionDetails?: () => void;
};

/** Telegram footer: reactions left · views · time · ticks right. */
function MessageBubbleFooterBarInner({
  time,
  isOutgoing,
  darkMode = false,
  metaIncomingColor,
  metaOutgoingColor,
  edited = false,
  viewCount,
  showViews = false,
  receiptStatus = null,
  showReceiptTicks = false,
  isSaved = false,
  adminBadgeLabel,
  reactionEntries,
  forceAnimatedReactions = false,
  onReact,
  onOpenReactionDetails,
}: Props) {
  const metaColor = isOutgoing ? metaOutgoingColor : metaIncomingColor;
  const hasReactions = Boolean(reactionEntries?.length);
  const showTicks = showReceiptTicks && isOutgoing && receiptStatus != null;
  const showViewCount = showViews && isOutgoing && viewCount != null && viewCount > 0;

  if (!hasReactions && !time && !showTicks && !showViewCount && !edited && !isSaved && !adminBadgeLabel) {
    return null;
  }

  return (
    <View style={[styles.bar, isOutgoing ? styles.barOutgoing : styles.barIncoming]}>
      <View style={[styles.reactionsSlot, !hasReactions && styles.reactionsSlotEmpty]}>
        {hasReactions && onReact && onOpenReactionDetails ? (
          <MessageReactionsRow
            entries={reactionEntries}
            darkMode={darkMode}
            bubbleTone={isOutgoing ? 'outgoing' : 'incoming'}
            forceAnimated={forceAnimatedReactions}
            variant="counts"
            placement="bottom"
            onReact={onReact}
            onOpenDetails={onOpenReactionDetails}
          />
        ) : null}
      </View>
      <View style={styles.metaSlot}>
        {showViewCount ? (
          <Text style={[styles.metaText, { color: metaColor }]}>{viewCount}</Text>
        ) : null}
        {edited ? (
          <View style={styles.editedWrap}>
            <Pencil size={10} color={metaColor} strokeWidth={2.2} />
            <Text style={[styles.metaText, styles.editedLabel, { color: metaColor }]}>edited</Text>
          </View>
        ) : null}
        {isSaved ? (
          <Bookmark size={11} color={metaColor} strokeWidth={2.4} style={styles.savedIcon} />
        ) : null}
        {adminBadgeLabel ? (
          <Shield size={11} color={metaColor} strokeWidth={2.4} style={styles.adminShield} />
        ) : null}
        <Text style={[styles.metaText, { color: metaColor }]}>{time}</Text>
        {showTicks ? (
          <MessageReceiptTicksWrap status={receiptStatus!} darkMode={darkMode} size={13} />
        ) : null}
      </View>
    </View>
  );
}

export const MessageBubbleFooterBar = memo(MessageBubbleFooterBarInner);

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
    alignSelf: 'stretch',
    minHeight: 18,
  },
  barIncoming: {
    alignSelf: 'stretch',
  },
  barOutgoing: {
    alignSelf: 'stretch',
  },
  reactionsSlot: {
    flexShrink: 1,
    flexGrow: 1,
    minWidth: 0,
  },
  reactionsSlotEmpty: {
    flexGrow: 0,
  },
  metaSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  metaText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '400',
    fontVariant: ['tabular-nums'],
    opacity: 0.85,
  },
  editedWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  editedLabel: {
    fontStyle: 'italic',
    fontWeight: '500',
  },
  savedIcon: {
    opacity: 0.9,
  },
  adminShield: {
    opacity: 0.9,
  },
});
