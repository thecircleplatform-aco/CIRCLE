import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand/index.js';
import { createJSONStorage, persist } from 'zustand/middleware.js';

const STORAGE_KEY = 'circle_chat_list_prefs_v2';

export type ChatRowKind = 'circle' | 'private' | 'group' | 'privateCircle' | 'miniCircle';

export function keyFor(kind: ChatRowKind, listRowId: string): string {
  if (kind === 'group') {
    const raw = listRowId.startsWith('group:') ? listRowId.slice(6) : listRowId;
    return `group:${raw}`;
  }
  return `${kind}:${listRowId}`;
}

type ChatListPrefsState = {
  /** Ordered pinned keys (`circle:slug` or `private:dm:uuid` or `group:chatId`). */
  pinOrder: string[];
  muted: Record<string, true>;
  /** Locally hidden rows (private remove-from-list). */
  hidden: Record<string, true>;
  /** Archived rows (hidden from main list until unarchived). */
  archived: Record<string, true>;
  togglePin: (kind: ChatRowKind, listRowId: string) => void;
  toggleMute: (kind: ChatRowKind, listRowId: string) => void;
  hideChat: (kind: ChatRowKind, listRowId: string) => void;
  toggleArchive: (kind: ChatRowKind, listRowId: string) => void;
  isPinned: (kind: ChatRowKind, listRowId: string) => boolean;
  isMuted: (kind: ChatRowKind, listRowId: string) => boolean;
  isHidden: (kind: ChatRowKind, listRowId: string) => boolean;
  isArchived: (kind: ChatRowKind, listRowId: string) => boolean;
  pinRank: (kind: ChatRowKind, listRowId: string) => number;
};

export const useChatListPreferencesStore = create<ChatListPrefsState>()(
  persist(
    (set, get) => ({
      pinOrder: [],
      muted: {},
      hidden: {},
      archived: {},

      isPinned: (kind, listRowId) => get().pinOrder.includes(keyFor(kind, listRowId)),

      isMuted: (kind, listRowId) => Boolean(get().muted[keyFor(kind, listRowId)]),

      isHidden: (kind, listRowId) => Boolean(get().hidden[keyFor(kind, listRowId)]),

      isArchived: (kind, listRowId) => Boolean(get().archived[keyFor(kind, listRowId)]),

      pinRank: (kind, listRowId) => {
        const k = keyFor(kind, listRowId);
        const i = get().pinOrder.indexOf(k);
        return i === -1 ? Number.POSITIVE_INFINITY : i;
      },

      togglePin: (kind, listRowId) => {
        const k = keyFor(kind, listRowId);
        set((s) => {
          const has = s.pinOrder.includes(k);
          const pinOrder = has ? s.pinOrder.filter((x) => x !== k) : [...s.pinOrder, k];
          return { pinOrder };
        });
      },

      toggleMute: (kind, listRowId) => {
        const k = keyFor(kind, listRowId);
        set((s) => {
          const next = { ...s.muted };
          if (next[k]) delete next[k];
          else next[k] = true;
          return { muted: next };
        });
      },

      hideChat: (kind, listRowId) => {
        const k = keyFor(kind, listRowId);
        set((s) => {
          const muted = { ...s.muted };
          delete muted[k];
          const pinOrder = s.pinOrder.filter((x) => x !== k);
          const archived = { ...s.archived };
          delete archived[k];
          return {
            hidden: { ...s.hidden, [k]: true },
            muted,
            pinOrder,
            archived,
          };
        });
      },

      toggleArchive: (kind, listRowId) => {
        const k = keyFor(kind, listRowId);
        set((s) => {
          const next = { ...s.archived };
          if (next[k]) delete next[k];
          else next[k] = true;
          return { archived: next };
        });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        pinOrder: s.pinOrder,
        muted: s.muted,
        hidden: s.hidden,
        archived: s.archived,
      }),
    }
  )
);

export function sortChatRowsByPins<T extends { id: string; kind: ChatRowKind; lastActivityAt: number }>(
  rows: T[],
  pinOrder: string[]
): T[] {
  const rank = (r: T) => {
    const k = keyFor(r.kind, r.id);
    const i = pinOrder.indexOf(k);
    return i === -1 ? Number.POSITIVE_INFINITY : i;
  };
  return [...rows].sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    if (ra !== rb) return ra - rb;
    return b.lastActivityAt - a.lastActivityAt;
  });
}
