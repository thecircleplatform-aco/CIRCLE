import { create } from 'zustand/index.js';

import type { DiscoverCircle, PrivateDmChat } from '../lib/circleSpacesApi';

export type ChatUnreadType = 'circle' | 'private';

type NotificationState = {
  unreadCircleChats: Record<string, number>;
  unreadPrivateChats: Record<string, number>;
  setUnreadCount: (chatId: string, type: ChatUnreadType, count: number) => void;
  /** Full sync from Chats list API (only chats in the payload keep counts; others cleared). */
  replaceUnreadFromLists: (circles: DiscoverCircle[], dms: PrivateDmChat[]) => void;
  clearAllUnread: () => void;
};

function sumRecord(rec: Record<string, number>): number {
  let n = 0;
  for (const v of Object.values(rec)) {
    if (Number.isFinite(v) && v > 0) n += v;
  }
  return n;
}

export function getTotalUnreadCount(): number {
  const s = useNotificationStore.getState();
  return sumRecord(s.unreadCircleChats) + sumRecord(s.unreadPrivateChats);
}

export function selectTotalUnreadCount(state: NotificationState): number {
  return sumRecord(state.unreadCircleChats) + sumRecord(state.unreadPrivateChats);
}

function circleRowKey(c: DiscoverCircle): string {
  return String(c.slug || c.circleId || '').trim();
}

export const useNotificationStore = create<NotificationState>((set) => ({
  unreadCircleChats: {},
  unreadPrivateChats: {},

  setUnreadCount: (chatId, type, count) => {
    const id = chatId.trim();
    if (!id) return;
    const safe = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    set((state) => {
      if (type === 'circle') {
        const next = { ...state.unreadCircleChats };
        if (safe <= 0) delete next[id];
        else next[id] = safe;
        return { unreadCircleChats: next };
      }
      const next = { ...state.unreadPrivateChats };
      if (safe <= 0) delete next[id];
      else next[id] = safe;
      return { unreadPrivateChats: next };
    });
  },

  replaceUnreadFromLists: (circles, dms) => {
    const unreadCircleChats: Record<string, number> = {};
    const unreadPrivateChats: Record<string, number> = {};
    for (const c of circles) {
      const id = circleRowKey(c);
      if (!id) continue;
      const n = Math.max(0, Math.floor(Number(c.unreadCount ?? 0)));
      if (n > 0) unreadCircleChats[id] = n;
    }
    for (const dm of dms) {
      const id = String(dm.peerUserId || '').trim();
      if (!id) continue;
      const n = Math.max(0, Math.floor(Number(dm.unreadCount ?? 0)));
      if (n > 0) unreadPrivateChats[id] = n;
    }
    set({ unreadCircleChats, unreadPrivateChats });
  },

  clearAllUnread: () => set({ unreadCircleChats: {}, unreadPrivateChats: {} }),
}));
