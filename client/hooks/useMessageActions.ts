import { useMemo } from 'react';
import type { MessageMenuItem } from '../components/MessageContextMenu';

type Input = {
  canTranslate: boolean;
  translatedAlready: boolean;
  canCopy?: boolean;
  onCopy: () => void;
  onReply: () => void;
  onTranslate: () => void;
  onDelete?: () => void;
  onReport?: () => void;
};

export function useMessageActions({
  canTranslate,
  translatedAlready,
  canCopy = true,
  onCopy,
  onReply,
  onTranslate,
  onDelete,
  onReport,
}: Input): MessageMenuItem[] {
  return useMemo(() => {
    const items: MessageMenuItem[] = [];
    if (canCopy) {
      items.push({ key: 'copy', label: 'Copy', onPress: onCopy });
    }
    items.push({ key: 'reply', label: 'Reply', onPress: onReply });
    if (canTranslate) {
      items.push({
        key: 'translate',
        label: translatedAlready ? 'Translate again…' : 'Translate…',
        onPress: onTranslate,
      });
    }
    if (onDelete) {
      items.push({
        key: 'delete_everyone',
        label: 'Delete for everyone',
        destructive: true,
        onPress: onDelete,
      });
    }
    if (onReport) {
      items.push({
        key: 'report',
        label: 'Report…',
        destructive: true,
        onPress: onReport,
      });
    }
    return items;
  }, [canCopy, canTranslate, onCopy, onDelete, onReply, onReport, onTranslate, translatedAlready]);
}
