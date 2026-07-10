import { useCallback, useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  clampChatListWidth,
  clampNavRailWidth,
  loadDesktopColumnWidths,
  saveDesktopColumnWidths,
  type DesktopColumnWidths,
} from '../lib/desktopColumnLayout';

export function useDesktopColumnWidths(enabled: boolean) {
  const { width: viewportWidth } = useWindowDimensions();
  const [widths, setWidths] = useState<DesktopColumnWidths>(() =>
    enabled ? loadDesktopColumnWidths() : { navRail: 0, chatList: 0 }
  );

  useEffect(() => {
    if (!enabled) return;
    setWidths((prev) => ({
      navRail: clampNavRailWidth(prev.navRail),
      chatList: clampChatListWidth(prev.chatList, viewportWidth, prev.navRail),
    }));
  }, [enabled, viewportWidth]);

  useEffect(() => {
    if (!enabled) return;
    saveDesktopColumnWidths(widths);
  }, [enabled, widths]);

  const setNavRailWidth = useCallback(
    (next: number) => {
      setWidths((prev) => {
        const navRail = clampNavRailWidth(next);
        const chatList = clampChatListWidth(prev.chatList, viewportWidth, navRail);
        return { navRail, chatList };
      });
    },
    [viewportWidth]
  );

  const setChatListWidth = useCallback(
    (next: number) => {
      setWidths((prev) => ({
        ...prev,
        chatList: clampChatListWidth(next, viewportWidth, prev.navRail),
      }));
    },
    [viewportWidth]
  );

  const resizeNavRailBy = useCallback(
    (deltaX: number) => {
      setWidths((prev) => {
        const navRail = clampNavRailWidth(prev.navRail + deltaX);
        const chatList = clampChatListWidth(prev.chatList, viewportWidth, navRail);
        return { navRail, chatList };
      });
    },
    [viewportWidth]
  );

  const resizeChatListBy = useCallback(
    (deltaX: number) => {
      setWidths((prev) => ({
        ...prev,
        chatList: clampChatListWidth(prev.chatList + deltaX, viewportWidth, prev.navRail),
      }));
    },
    [viewportWidth]
  );

  return {
    navRailWidth: widths.navRail,
    chatListWidth: widths.chatList,
    setNavRailWidth,
    setChatListWidth,
    resizeNavRailBy,
    resizeChatListBy,
  };
}
