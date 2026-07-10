import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ServerMessage } from './circleMessagesApi';

export const CHAT_MESSAGES_STORAGE_PREFIX = 'circle:chat-messages:v1:';

const MAX_CACHED_CHATS = 40;
const MAX_MESSAGES_PER_CHAT = 120;

export type ChatMessagesSnapshot = {
  messages: ServerMessage[];
  dmPeerLastReadAt: number | null;
  apiBase?: string;
  savedAt: number;
};

function storageKey(userId: string, chatId: string): string {
  return `${CHAT_MESSAGES_STORAGE_PREFIX}${userId.trim()}:${chatId.trim()}`;
}

function indexKey(userId: string): string {
  return `${CHAT_MESSAGES_STORAGE_PREFIX}${userId.trim()}:__index__`;
}

function memoryKey(userId: string, chatId: string): string {
  return `${userId.trim()}:${chatId.trim()}`;
}

const byChat = new Map<string, ChatMessagesSnapshot>();

function normalizeSnapshot(parsed: Partial<ChatMessagesSnapshot>): ChatMessagesSnapshot | null {
  const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
  if (messages.length === 0) return null;
  return {
    messages,
    dmPeerLastReadAt:
      typeof parsed.dmPeerLastReadAt === 'number' && Number.isFinite(parsed.dmPeerLastReadAt)
        ? parsed.dmPeerLastReadAt
        : null,
    apiBase: parsed.apiBase,
    savedAt: Number(parsed.savedAt) || 0,
  };
}

/** Instant read from in-memory cache (no AsyncStorage round-trip). */
export function readChatMessagesMemoryCache(
  userId: string,
  chatId: string,
  expectedApiBase?: string
): ChatMessagesSnapshot | null {
  const uid = userId.trim();
  const cid = chatId.trim();
  if (!uid || !cid) return null;
  const hit = byChat.get(memoryKey(uid, cid));
  if (!hit) return null;
  if (expectedApiBase && hit.apiBase && hit.apiBase !== expectedApiBase) {
    byChat.delete(memoryKey(uid, cid));
    return null;
  }
  return hit;
}

async function touchChatIndex(userId: string, chatId: string): Promise<void> {
  const uid = userId.trim();
  const cid = chatId.trim();
  if (!uid || !cid) return;
  try {
    const raw = await AsyncStorage.getItem(indexKey(uid));
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    const next = [cid, ...list.filter((id) => id !== cid)].slice(0, MAX_CACHED_CHATS);
    await AsyncStorage.setItem(indexKey(uid), JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export async function loadChatMessagesSnapshot(
  userId: string,
  chatId: string,
  expectedApiBase?: string
): Promise<ChatMessagesSnapshot | null> {
  const mem = readChatMessagesMemoryCache(userId, chatId, expectedApiBase);
  if (mem) return mem;

  const uid = userId.trim();
  const cid = chatId.trim();
  if (!uid || !cid) return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid, cid));
    if (!raw) return null;
    const snapshot = normalizeSnapshot(JSON.parse(raw) as Partial<ChatMessagesSnapshot>);
    if (!snapshot) return null;
    if (expectedApiBase && snapshot.apiBase && snapshot.apiBase !== expectedApiBase) {
      return null;
    }
    byChat.set(memoryKey(uid, cid), snapshot);
    return snapshot;
  } catch {
    return null;
  }
}

export async function saveChatMessagesSnapshot(
  userId: string,
  chatId: string,
  messages: ServerMessage[],
  dmPeerLastReadAt: number | null,
  apiBase: string
): Promise<void> {
  const uid = userId.trim();
  const cid = chatId.trim();
  if (!uid || !cid || messages.length === 0) return;
  const payload: ChatMessagesSnapshot = {
    messages: messages.slice(-MAX_MESSAGES_PER_CHAT),
    dmPeerLastReadAt,
    apiBase,
    savedAt: Date.now(),
  };
  byChat.set(memoryKey(uid, cid), payload);
  try {
    await AsyncStorage.setItem(storageKey(uid, cid), JSON.stringify(payload));
    await touchChatIndex(uid, cid);
  } catch {
    /* quota / private mode */
  }
}

/** Load recent chat threads from disk into memory (survives app restart). */
export async function hydrateChatMessagesMemoryCache(userId: string): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  try {
    const raw = await AsyncStorage.getItem(indexKey(uid));
    const chatIds = raw ? (JSON.parse(raw) as string[]) : [];
    if (!Array.isArray(chatIds) || chatIds.length === 0) return;
    const keys = chatIds
      .filter((id) => typeof id === 'string' && id.trim())
      .slice(0, MAX_CACHED_CHATS)
      .map((id) => storageKey(uid, id.trim()));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [key, value] of pairs) {
      if (!value) continue;
      const cid = key.slice(`${CHAT_MESSAGES_STORAGE_PREFIX}${uid}:`.length);
      if (!cid || cid === '__index__') continue;
      try {
        const snapshot = normalizeSnapshot(JSON.parse(value) as Partial<ChatMessagesSnapshot>);
        if (!snapshot) continue;
        const memKey = memoryKey(uid, cid);
        const prev = byChat.get(memKey);
        if (!prev || snapshot.savedAt >= prev.savedAt) {
          byChat.set(memKey, snapshot);
        }
      } catch {
        /* corrupt row */
      }
    }
  } catch {
    /* ignore */
  }
}
