import { Platform } from 'react-native';

import { postMessage, type ServerMessage } from './circleMessagesApi';
import { useMessageOutboxStore } from './messageOutbox';

export class QueuedChatMessageError extends Error {
  constructor() {
    super('Message queued — will send when you are back online');
    this.name = 'QueuedChatMessageError';
  }
}

function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('network') || msg.includes('failed to fetch') || msg.includes('offline');
}

function looksOffline(): boolean {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && !navigator.onLine;
}

/** Post a chat message; queue to outbox when offline instead of failing silently. */
export async function postMessageResilient(
  userId: string,
  chatId: string,
  body: Record<string, unknown>
): Promise<ServerMessage> {
  if (looksOffline()) {
    const store = useMessageOutboxStore.getState();
    if (!store.hydrated) await store.hydrate();
    await store.enqueue(chatId, body);
    throw new QueuedChatMessageError();
  }
  try {
    return await postMessage(userId, chatId, body);
  } catch (e) {
    if (isNetworkFailure(e)) {
      const store = useMessageOutboxStore.getState();
      if (!store.hydrated) await store.hydrate();
      await store.enqueue(chatId, body);
      throw new QueuedChatMessageError();
    }
    throw e;
  }
}
