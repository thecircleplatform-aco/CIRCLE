import { Platform } from 'react-native';

export const DESKTOP_NAV_RAIL_MIN = 56;
export const DESKTOP_NAV_RAIL_MAX = 128;
export const DESKTOP_NAV_RAIL_DEFAULT = 76;

export const DESKTOP_CHAT_LIST_MIN = 260;
export const DESKTOP_CHAT_LIST_MAX = 560;
export const DESKTOP_CHAT_LIST_DEFAULT = 380;

/** Keep the main (third) column usable while dragging. */
export const DESKTOP_MAIN_MIN = 320;

export const DESKTOP_COLUMN_RESIZE_HANDLE_WIDTH = 6;

const STORAGE_KEY = 'circle.desktop.columnWidths.v1';

export type DesktopColumnWidths = {
  navRail: number;
  chatList: number;
};

function readStorage(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStorage(raw: string): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    /* ignore quota / private mode */
  }
}

export function clampNavRailWidth(value: number): number {
  return Math.round(Math.min(DESKTOP_NAV_RAIL_MAX, Math.max(DESKTOP_NAV_RAIL_MIN, value)));
}

export function clampChatListWidth(
  value: number,
  viewportWidth?: number,
  navRailWidth = DESKTOP_NAV_RAIL_DEFAULT
): number {
  let max = DESKTOP_CHAT_LIST_MAX;
  if (typeof viewportWidth === 'number' && viewportWidth > 0) {
    const handles = DESKTOP_COLUMN_RESIZE_HANDLE_WIDTH * 2;
    max = Math.min(
      max,
      viewportWidth - navRailWidth - DESKTOP_MAIN_MIN - handles
    );
  }
  max = Math.max(DESKTOP_CHAT_LIST_MIN, max);
  return Math.round(Math.min(max, Math.max(DESKTOP_CHAT_LIST_MIN, value)));
}

export function loadDesktopColumnWidths(): DesktopColumnWidths {
  const raw = readStorage();
  if (!raw) {
    return { navRail: DESKTOP_NAV_RAIL_DEFAULT, chatList: DESKTOP_CHAT_LIST_DEFAULT };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DesktopColumnWidths>;
    return {
      navRail: clampNavRailWidth(Number(parsed.navRail ?? DESKTOP_NAV_RAIL_DEFAULT)),
      chatList: clampChatListWidth(Number(parsed.chatList ?? DESKTOP_CHAT_LIST_DEFAULT)),
    };
  } catch {
    return { navRail: DESKTOP_NAV_RAIL_DEFAULT, chatList: DESKTOP_CHAT_LIST_DEFAULT };
  }
}

export function saveDesktopColumnWidths(widths: DesktopColumnWidths): void {
  writeStorage(
    JSON.stringify({
      navRail: clampNavRailWidth(widths.navRail),
      chatList: clampChatListWidth(widths.chatList),
    })
  );
}
