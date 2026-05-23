import { useCallback, useEffect, useRef, useState } from 'react';
import type { ViewToken } from 'react-native';

import { recordChatMessageViews, type ChatListMessage } from './circleMessagesApi';
import type { ChatMode } from './chatRoute';
import { getOrCreateDeviceFingerprint } from './deviceFingerprint';

const EDDIE_AGENT_ID = 'eddie-agent';
const GHOST_AGENT_ID = 'ghost-agent';

function isAgentChannelPost(m: ChatListMessage): m is ChatListMessage & { kind: 'text' } {
  return (
    m.kind === 'text' &&
    (m.senderId === EDDIE_AGENT_ID || m.senderId === GHOST_AGENT_ID)
  );
}

function isTrackableCircleMessage(m: ChatListMessage, viewerUserId: string, chatMode: ChatMode): boolean {
  if (chatMode !== 'circle' && chatMode !== 'group') return false;
  if (m.kind !== 'text' && m.kind != null) return false;
  const sid = typeof m.senderId === 'string' ? m.senderId : '';
  if (!sid || sid === viewerUserId) return false;
  return true;
}

function shouldRecordView(
  m: ChatListMessage,
  viewerUserId: string,
  chatMode: ChatMode
): boolean {
  if (isTrackableCircleMessage(m, viewerUserId, chatMode)) return true;
  return isAgentChannelPost(m);
}

export function useAgentPostViewTracking(
  userId: string | undefined,
  chatId: string | undefined,
  chatMode: ChatMode = 'circle'
) {
  const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
  const recordedRef = useRef(new Set<string>());
  const pendingRef = useRef(new Set<string>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userIdRef = useRef(userId);
  const chatIdRef = useRef(chatId);
  const chatModeRef = useRef(chatMode);

  useEffect(() => {
    userIdRef.current = userId;
    chatIdRef.current = chatId;
    chatModeRef.current = chatMode;
  }, [userId, chatId, chatMode]);

  const flush = useCallback(async () => {
    const uid = userIdRef.current;
    const cid = chatIdRef.current;
    if (!uid || !cid) return;
    const ids = [...pendingRef.current];
    pendingRef.current.clear();
    if (!ids.length) return;
    const toSend = ids.filter((id) => !recordedRef.current.has(id));
    if (!toSend.length) return;
    toSend.forEach((id) => recordedRef.current.add(id));
    try {
      const fp = await getOrCreateDeviceFingerprint();
      const counts = await recordChatMessageViews(uid, cid, toSend, fp);
      setViewCounts((prev) => {
        const next = { ...prev };
        for (const id of toSend) {
          const fromApi = counts[id];
          if (typeof fromApi === 'number' && Number.isFinite(fromApi)) {
            next[id] = Math.max(0, Math.floor(fromApi));
          } else {
            next[id] = Math.max(prev[id] ?? 0, 1);
          }
        }
        return next;
      });
    } catch {
      toSend.forEach((id) => recordedRef.current.delete(id));
    }
  }, []);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  const queue = useCallback((ids: string[]) => {
    for (const id of ids) pendingRef.current.add(id);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      void flushRef.current();
    }, 450);
  }, []);

  const queueRef = useRef(queue);
  queueRef.current = queue;

  /** FlatList requires a stable reference — never change after mount. */
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const uid = userIdRef.current;
      const mode = chatModeRef.current;
      if (!uid) return;
      const ids = viewableItems
        .map((v) => v.item as ChatListMessage)
        .filter((m) => shouldRecordView(m, uid, mode))
        .map((m) => m.id);
      if (ids.length) queueRef.current(ids);
    }
  ).current;

  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 55,
    minimumViewTime: 280,
  }).current;

  const resolveViewCount = useCallback(
    (m: ChatListMessage, opts?: { isOutgoing?: boolean }) => {
      const uid = userIdRef.current;
      const mode = chatModeRef.current;
      const isOutgoing = Boolean(opts?.isOutgoing);
      const showOwnCircleViews =
        isOutgoing &&
        uid &&
        (mode === 'circle' || mode === 'group') &&
        m.senderId === uid;
      const showAgentViews = isAgentChannelPost(m);
      if (!showOwnCircleViews && !showAgentViews) return 0;
      const fromServer =
        typeof m.viewCount === 'number' && Number.isFinite(m.viewCount)
          ? Math.max(0, Math.floor(m.viewCount))
          : 0;
      const tracked = viewCounts[m.id];
      if (typeof tracked === 'number' && tracked > 0) return tracked;
      return fromServer;
    },
    [viewCounts]
  );

  return { onViewableItemsChanged, viewabilityConfig, resolveViewCount };
}
