import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { circleApiBaseUrl } from '@/lib/circleApiEnv';
import {
  loadChatMessagesSnapshot,
  readChatMessagesMemoryCache,
  saveChatMessagesSnapshot,
} from '@/lib/chatMessagesStorage';
import { markChatReadApi } from '@/lib/circleSpacesApi';
import { useNotificationStore } from '@/hooks/useNotificationStore';
import { fetchMessages, type ChatListMessage } from '../services/messagesApi';
import { mergeFetchedSnapshotIntoMessages } from '../utils/chatMessageMerge';
import type { ChatMode } from '@/lib/chatRoute';

export type UseChatThreadMessagesOptions = {
  userId: string | null;
  chatId: string | null;
  chatMode: ChatMode | string;
  routeTarget: string;
  enabled?: boolean;
};

export type UseChatThreadMessagesResult = {
  messages: ChatListMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatListMessage[]>>;
  dmPeerLastReadAt: number | null;
  setDmPeerLastReadAt: React.Dispatch<React.SetStateAction<number | null>>;
  refresh: () => Promise<void>;
  offlineFromCache: boolean;
};

function readCachedThread(
  userId: string,
  chatId: string
): { messages: ChatListMessage[]; dmPeerLastReadAt: number | null } | null {
  const apiBase = circleApiBaseUrl();
  const mem = readChatMessagesMemoryCache(userId, chatId, apiBase);
  if (mem && mem.messages.length > 0) {
    return { messages: mem.messages, dmPeerLastReadAt: mem.dmPeerLastReadAt };
  }
  return null;
}

/**
 * REST load + mark-read for a single chat thread.
 * Hydrates from in-memory cache first (instant), then disk, then network.
 */
export function useChatThreadMessages(options: UseChatThreadMessagesOptions): UseChatThreadMessagesResult {
  const { userId, chatId, chatMode, routeTarget, enabled = true } = options;
  const [messages, setMessages] = useState<ChatListMessage[]>(() => {
    if (!userId || !chatId) return [];
    return readCachedThread(userId, chatId)?.messages ?? [];
  });
  const [dmPeerLastReadAt, setDmPeerLastReadAt] = useState<number | null>(() => {
    if (!userId || !chatId) return null;
    return readCachedThread(userId, chatId)?.dmPeerLastReadAt ?? null;
  });
  const [offlineFromCache, setOfflineFromCache] = useState(false);

  const applyCachedSnapshot = useCallback(
    (cached: { messages: ChatListMessage[]; dmPeerLastReadAt: number | null } | null) => {
      if (!cached || cached.messages.length === 0) return false;
      setMessages(cached.messages);
      setDmPeerLastReadAt(cached.dmPeerLastReadAt);
      return true;
    },
    []
  );

  const refresh = useCallback(async () => {
    if (!userId || !chatId) return;
    const apiBase = circleApiBaseUrl();
    setOfflineFromCache(false);
    try {
      const { messages: list, dmPeerLastReadAt: peerRead } = await fetchMessages(userId, chatId, {
        limit: 100,
      });
      setMessages((prev) => mergeFetchedSnapshotIntoMessages(prev, list));
      setDmPeerLastReadAt(peerRead);
      void saveChatMessagesSnapshot(userId, chatId, list, peerRead, apiBase);
    } catch (e) {
      const mem = readChatMessagesMemoryCache(userId, chatId, apiBase);
      if (mem && applyCachedSnapshot(mem)) {
        setOfflineFromCache(true);
        return;
      }
      const cached = await loadChatMessagesSnapshot(userId, chatId, apiBase);
      if (cached && applyCachedSnapshot(cached)) {
        setOfflineFromCache(true);
        return;
      }
      throw e;
    }
  }, [userId, chatId, applyCachedSnapshot]);

  useLayoutEffect(() => {
    if (!userId || !chatId) {
      setMessages([]);
      setDmPeerLastReadAt(null);
      return;
    }
    const cached = readCachedThread(userId, chatId);
    setMessages(cached?.messages ?? []);
    setDmPeerLastReadAt(cached?.dmPeerLastReadAt ?? null);
    const apiBase = circleApiBaseUrl();
    const mem = readChatMessagesMemoryCache(userId, chatId, apiBase);
    if (mem) {
      applyCachedSnapshot(mem);
    }
  }, [userId, chatId, applyCachedSnapshot]);

  useEffect(() => {
    if (!enabled || !userId || !chatId) {
      return;
    }
    let cancelled = false;
    const apiBase = circleApiBaseUrl();

    void (async () => {
      const cached =
        readChatMessagesMemoryCache(userId, chatId, apiBase) ??
        (await loadChatMessagesSnapshot(userId, chatId, apiBase));
      if (!cancelled && cached) {
        applyCachedSnapshot(cached);
      }

      try {
        const { messages: list, dmPeerLastReadAt: peerRead } = await fetchMessages(userId, chatId, {
          limit: 100,
        });
        if (!cancelled) {
          setMessages((prev) => mergeFetchedSnapshotIntoMessages(prev, list));
          setDmPeerLastReadAt(peerRead);
          setOfflineFromCache(false);
        }
        void saveChatMessagesSnapshot(userId, chatId, list, peerRead, apiBase);
        try {
          await markChatReadApi(userId, chatId);
          const { setUnreadCount } = useNotificationStore.getState();
          if (chatMode === 'circle') {
            setUnreadCount(routeTarget, 'circle', 0);
          } else if (chatMode === 'group') {
            setUnreadCount(routeTarget, 'group', 0);
          } else {
            setUnreadCount(routeTarget, 'private', 0);
          }
        } catch (e) {
          if (!cancelled) console.warn('[mark-read]', e);
        }
      } catch (e) {
        if (!cancelled) {
          if (cached) {
            setOfflineFromCache(true);
          } else {
            console.warn('[messages] load', e);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, chatId, chatMode, routeTarget, enabled, applyCachedSnapshot]);

  useEffect(() => {
    if (!userId || !chatId || messages.length === 0) return;
    const timer = setTimeout(() => {
      void saveChatMessagesSnapshot(
        userId,
        chatId,
        messages,
        dmPeerLastReadAt,
        circleApiBaseUrl()
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [userId, chatId, messages, dmPeerLastReadAt]);

  return {
    messages,
    setMessages,
    dmPeerLastReadAt,
    setDmPeerLastReadAt,
    refresh,
    offlineFromCache,
  };
}
