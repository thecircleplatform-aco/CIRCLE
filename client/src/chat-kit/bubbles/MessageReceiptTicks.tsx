import React, { memo } from 'react';
import { AlertCircle, Check, CheckCheck } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { TelegramClock } from '@/components/chat/TelegramClock';
import type { OutgoingReceiptStatus } from '@/src/chats/utils/chatMessageMerge';

const READ_COLOR = '#38bdf8';
const FAILED_COLOR = '#ef4444';
const MUTED_DARK = '#94969e';
const MUTED_LIGHT = '#94a3b8';

type Props = {
  status: OutgoingReceiptStatus;
  darkMode?: boolean;
  size?: number;
};

function MessageReceiptTicksInner({ status, darkMode = false, size = 14 }: Props) {
  const muted = darkMode ? MUTED_DARK : MUTED_LIGHT;
  const stroke = 2.4;

  switch (status) {
    case 'sending':
      return <TelegramClock size={size - 1} color={muted} />;
    case 'failed':
      return <AlertCircle size={size} color={FAILED_COLOR} strokeWidth={stroke} />;
    case 'sent':
      return <Check size={size} color={muted} strokeWidth={stroke} />;
    case 'read':
      return <CheckCheck size={size} color={READ_COLOR} strokeWidth={stroke} />;
    default:
      return null;
  }
}

export const MessageReceiptTicks = memo(MessageReceiptTicksInner);

/** Wrapper for consistent alignment in meta rows and time chips. */
export function MessageReceiptTicksWrap({
  status,
  darkMode,
  size,
}: Props) {
  return (
    <View style={styles.wrap}>
      <MessageReceiptTicks status={status} darkMode={darkMode} size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
});
