import { useMemo } from 'react';
import type { MessageMenuItem } from '../components/MessageContextMenu';

type Input = {
  canTranslate: boolean;
  translatedAlready: boolean;
  canCopy?: boolean;
  onCopy: () => void;
  onReply: () => void;
  onTranslate: () => void;
  onChooseTranslateLanguage?: () => void;
  /** Opens delete-for-me / delete-for-everyone picker. */
  onDeleteMenu?: () => void;
  onReport?: () => void;
};

export function useMessageActions({
  canTranslate,
  translatedAlready,
  canCopy = true,
  onCopy,
  onReply,
  onTranslate,
  onChooseTranslateLanguage,
  onDeleteMenu,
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
        label: translatedAlready ? 'Translate again' : 'Translate',
        onPress: onTranslate,
      });
      if (onChooseTranslateLanguage) {
        items.push({
          key: 'translate_pick_lang',
          label: 'Choose language…',
          onPress: onChooseTranslateLanguage,
        });
      }
    }
    if (onDeleteMenu) {
      items.push({
        key: 'delete',
        label: 'Delete…',
        destructive: true,
        keepPopoverOpen: true,
        onPress: onDeleteMenu,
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
  }, [canCopy, canTranslate, onChooseTranslateLanguage, onCopy, onDeleteMenu, onReply, onReport, onTranslate, translatedAlready]);
}
