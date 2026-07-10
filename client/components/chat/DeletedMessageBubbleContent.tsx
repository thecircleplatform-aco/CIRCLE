import React from 'react';
import { type StyleProp, type TextStyle } from 'react-native';

import type { ChatListMessage } from '@/lib/circleMessagesApi';

import { DeletedMessageTombstone } from './DeletedMessageTombstone';
import { RecallCountdownBubble } from './RecallCountdownBubble';

type RecallProps = React.ComponentProps<typeof RecallCountdownBubble>;

type Props = {
  item: ChatListMessage;
  isOutgoing: boolean;
  tombstoneText: string;
  tombstoneTextStyle?: StyleProp<TextStyle>;
  highlightQuery?: string;
  matchStyle?: StyleProp<TextStyle>;
  recall?: RecallProps | null;
};

export function DeletedMessageBubbleContent({
  item,
  isOutgoing,
  tombstoneText,
  tombstoneTextStyle,
  highlightQuery = '',
  matchStyle,
  recall = null,
}: Props) {
  const showRecall =
    recall != null &&
    isOutgoing &&
    item.kind === 'deleted' &&
    item.canRecall &&
    typeof item.recallableUntil === 'number';

  if (showRecall) {
    return (
      <RecallCountdownBubble {...recall} tombstoneText={tombstoneText} tombstoneTextStyle={tombstoneTextStyle} />
    );
  }

  return (
    <DeletedMessageTombstone
      text={tombstoneText}
      textStyle={tombstoneTextStyle}
      highlightQuery={highlightQuery}
      matchStyle={matchStyle}
    />
  );
}
