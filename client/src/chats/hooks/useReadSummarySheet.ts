import { useCallback, useState } from 'react';
import { fetchMessageReadSummary, type ChatListMessage } from '../../../lib/circleMessagesApi';
import type { ReadSummarySheetData } from '../components/ReadSummarySheet';

function isPendingChatMessage(item: ChatListMessage): boolean {
  return (
    item.kind === 'image_pending' ||
    item.kind === 'video_pending' ||
    item.kind === 'voice_pending'
  );
}

export type UseReadSummarySheetOptions = {
  userId: string | null;
  chatId: string | null;
  onOpen?: () => void;
};

export function useReadSummarySheet({ userId, chatId, onOpen }: UseReadSummarySheetOptions) {
  const [sheet, setSheet] = useState<ReadSummarySheetData | null>(null);

  const close = useCallback(() => setSheet(null), []);

  const openForMessage = useCallback(
    (item: ChatListMessage) => {
      const uid = userId;
      const cid = chatId;
      if (!uid || !cid) return;
      if (item.kind === 'deleted') return;
      if (isPendingChatMessage(item)) return;
      if (String(item.id || '').startsWith('pending-')) return;
      if ((item as { status?: string }).status === 'sending') return;
      if (String(item.senderId || '').trim() !== uid.trim()) return;
      onOpen?.();
      setSheet({ messageId: item.id, loading: true, readers: [], error: null });
      void (async () => {
        const mid = item.id;
        try {
          const { readers, unavailable } = await fetchMessageReadSummary(uid, cid, mid);
          setSheet((prev) =>
            prev?.messageId === mid
              ? {
                  messageId: mid,
                  loading: false,
                  readers,
                  error: unavailable
                    ? 'This message is not on the server yet. Try again after it finishes sending.'
                    : null,
                }
              : prev
          );
        } catch (e) {
          setSheet((prev) =>
            prev?.messageId === mid
              ? {
                  messageId: mid,
                  loading: false,
                  readers: [],
                  error: e instanceof Error ? e.message : String(e),
                }
              : prev
          );
        }
      })();
    },
    [userId, chatId, onOpen]
  );

  return {
    sheet,
    visible: sheet != null,
    openForMessage,
    close,
  };
}
