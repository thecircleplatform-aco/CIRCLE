import { useMemo } from 'react';
import type { MessageMenuItem } from '../components/MessageContextMenu';

type Input = {
  canTranslate: boolean;
  translatedAlready: boolean;
  onCopy: () => void;
  onReply: () => void;
  onTranslate: () => void;
  onDelete?: () => void;
};

export function useMessageActions({
  canTranslate,
  translatedAlready,
  onCopy,
  onReply,
  onTranslate,
  onDelete,
}: Input): MessageMenuItem[] {
  return useMemo(() => {
    const items: MessageMenuItem[] = [
      { key: 'copy', label: 'Copy', onPress: onCopy },
      { key: 'reply', label: 'Reply', onPress: onReply },
    ];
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
    return items;
  }, [canTranslate, onCopy, onDelete, onReply, onTranslate, translatedAlready]);
}
