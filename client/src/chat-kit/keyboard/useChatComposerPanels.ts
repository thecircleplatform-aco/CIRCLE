import { useCallback, useState, type RefObject } from 'react';
import { Keyboard } from 'react-native';

import type { ChatComposerRef } from '@/components/ChatComposer';
import type { SubKeyboardView } from '@/components/ChatComposerAccessoryPanel';

import { useChatAccessoryHeight } from './useChatKeyboardSlot';
import { KEYBOARD_PANEL_SPRING_SETTLE_MS } from './keyboardPanelMotion';

export function useChatComposerPanels(composerRef: RefObject<ChatComposerRef | null>) {
  const [composerAccessory, setComposerAccessory] = useState<null | { view: SubKeyboardView }>(
    null
  );
  const [accessoryClosing, setAccessoryClosing] = useState(false);
  const { accessoryHeight, onAccessoryLayout } = useChatAccessoryHeight();
  const accessoryOpen = composerAccessory != null;
  const showAccessoryPanel = composerAccessory != null;

  const openSubKeyboard = useCallback(
    (view: SubKeyboardView = 'emoji') => {
      setAccessoryClosing(false);
      composerRef.current?.blurInput();
      Keyboard.dismiss();
      setComposerAccessory({ view });
      // Android Gboard can re-open after a single dismiss — blur again next frame.
      requestAnimationFrame(() => {
        composerRef.current?.blurInput();
        Keyboard.dismiss();
      });
    },
    [composerRef]
  );

  const openSmileyPanel = useCallback(() => {
    openSubKeyboard('emoji');
  }, [openSubKeyboard]);

  const beginAccessoryClose = useCallback(() => {
    if (!composerAccessory) return;
    setAccessoryClosing(true);
  }, [composerAccessory]);

  const collapseComposerAccessory = useCallback(() => {
    beginAccessoryClose();
    setTimeout(() => {
      composerRef.current?.focusInput();
    }, KEYBOARD_PANEL_SPRING_SETTLE_MS);
  }, [composerRef, beginAccessoryClose]);

  const completeAccessoryClose = useCallback(() => {
    setComposerAccessory(null);
    setAccessoryClosing(false);
    Keyboard.dismiss();
    requestAnimationFrame(() => {
      composerRef.current?.blurInput();
    });
  }, [composerRef]);

  /** Close panel without opening the OS keyboard (tap backdrop / scroll). */
  const onAccessoryCloseOnly = beginAccessoryClose;

  /** User tapped the text field — close sticker panel, then show keyboard. */
  const onComposerInputFocus = useCallback(() => {
    if (composerAccessory != null) {
      beginAccessoryClose();
    }
  }, [composerAccessory, beginAccessoryClose]);

  const onAccessoryViewChange = useCallback((view: SubKeyboardView) => {
    setComposerAccessory((prev) => (prev ? { view } : { view }));
  }, []);

  const dismissAccessoryForMedia = useCallback(() => {
    setComposerAccessory(null);
    Keyboard.dismiss();
  }, []);

  return {
    composerAccessory,
    setComposerAccessory,
    accessoryOpen,
    accessoryClosing,
    showAccessoryPanel,
    completeAccessoryClose,
    accessoryHeight,
    onAccessoryLayout,
    openSubKeyboard,
    openSmileyPanel,
    collapseComposerAccessory,
    onAccessoryCloseOnly,
    onAccessoryViewChange,
    dismissAccessoryForMedia,
    onComposerInputFocus,
  };
}
