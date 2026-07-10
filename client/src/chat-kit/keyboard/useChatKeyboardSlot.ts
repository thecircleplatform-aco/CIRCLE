import { useCallback, useState } from 'react';
import { Keyboard } from 'react-native';

/** Accessory panel body (~340) + compact category nav strip (40). */
export const CHAT_ACCESSORY_PANEL_HEIGHT = 380;

/**
 * Responsive accessory panel height: the full height where it fits (desktop /
 * tall phones), clamped to ~45% of the window on short screens so the docked
 * footer sheet never dominates the chat.
 */
export function chatAccessoryPanelHeight(windowHeight: number): number {
  return Math.min(CHAT_ACCESSORY_PANEL_HEIGHT, Math.max(280, Math.round(windowHeight * 0.45)));
}

export type ChatKeyboardSlot = 'closed' | 'keyboard' | 'accessory';

export function useChatAccessoryHeight() {
  const [accessoryHeight, setAccessoryHeight] = useState(CHAT_ACCESSORY_PANEL_HEIGHT);

  const onAccessoryLayout = useCallback((height: number) => {
    if (height > 0 && Math.abs(height - accessoryHeight) > 2) {
      setAccessoryHeight(Math.ceil(height));
    }
  }, [accessoryHeight]);

  return { accessoryHeight, onAccessoryLayout };
}

export function dismissKeyboardForAccessory() {
  Keyboard.dismiss();
}
