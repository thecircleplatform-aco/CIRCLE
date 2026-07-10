import { Platform } from 'react-native';

/** Narrow icon + label rail (Telegram-style). */
export const DESKTOP_NAV_RAIL_WIDTH = 76;

/** Middle column — chat list. */
export const DESKTOP_CHAT_LIST_WIDTH = 380;

/** Minimum viewport width for list + thread split. */
export const DESKTOP_CHATS_SPLIT_MIN_WIDTH = 900;

export function shouldUseDesktopChatsSplit(viewportWidth?: number): boolean {
  if (Platform.OS !== 'web') return false;
  const w =
    typeof viewportWidth === 'number' && viewportWidth > 0
      ? viewportWidth
      : typeof window !== 'undefined'
        ? window.innerWidth
        : 0;
  return w >= DESKTOP_CHATS_SPLIT_MIN_WIDTH;
}
