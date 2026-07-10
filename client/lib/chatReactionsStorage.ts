import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ChatMessageReactions } from './chatReactions';

const PREFIX = 'circle:chat-reactions:v1:';

function storageKey(userId: string, chatId: string): string {
  return `${PREFIX}${userId.trim()}:${chatId.trim()}`;
}

export async function loadChatMessageReactions(
  userId: string,
  chatId: string
): Promise<ChatMessageReactions> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId, chatId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ChatMessageReactions;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveChatMessageReactions(
  userId: string,
  chatId: string,
  reactions: ChatMessageReactions
): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(userId, chatId), JSON.stringify(reactions));
  } catch {
    /* ignore */
  }
}
