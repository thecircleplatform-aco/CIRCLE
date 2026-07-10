import { useCallback } from 'react';
import { postMessage, type ServerMessage } from '../services/messagesApi';

export type UseChatSendOptions = {
  userId: string | null;
  chatId: string | null;
  onSent?: (msg: ServerMessage) => void;
  onError?: (err: unknown) => void;
};

/**
 * Send pipeline for chat thread (REST). Socket receive handled by useChatThreadSocket.
 */
export function useChatSend({ userId, chatId, onSent, onError }: UseChatSendOptions) {
  const sendText = useCallback(
    async (text: string, extra?: Record<string, unknown>) => {
      if (!userId || !chatId) return null;
      try {
        const msg = await postMessage(userId, chatId, { kind: 'text', text, ...extra });
        onSent?.(msg);
        return msg;
      } catch (e) {
        onError?.(e);
        throw e;
      }
    },
    [userId, chatId, onSent, onError]
  );

  return { sendText };
}
