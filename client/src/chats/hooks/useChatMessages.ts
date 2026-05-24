import type { Dispatch, SetStateAction } from 'react';
import type { ChatListMessage } from '../../../lib/circleMessagesApi';

/** Options for the chat message list hook (socket + REST wiring — not yet extracted). */
export type UseChatMessagesOptions = {
  userId: string | null;
  chatId: string | null;
  /** When false, skip fetch/subscribe until the thread is ready. */
  enabled?: boolean;
};

export type UseChatMessagesResult = {
  messages: ChatListMessage[];
  loading: boolean;
  error: string | null;
  /** Append or replace local list (stub — implemented in ChatScreen today). */
  setMessages: Dispatch<SetStateAction<ChatListMessage[]>>;
  refresh: () => Promise<void>;
};

/**
 * Message list state + socket subscription for a single chat thread.
 * Stub: full extraction from ChatScreen is planned in a follow-up slice.
 */
export function useChatMessages(_options: UseChatMessagesOptions): UseChatMessagesResult {
  const noopRefresh = async () => {};
  return {
    messages: [],
    loading: false,
    error: null,
    setMessages: () => {},
    refresh: noopRefresh,
  };
}
