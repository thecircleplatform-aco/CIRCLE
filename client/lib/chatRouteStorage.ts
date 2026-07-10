import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ChatMode } from './chatRoute';
import type { ChatsListSnapshot } from './chatsListStorage';

const PREFIX = 'circle:chat-route:v1:';

export type ChatRouteSnapshot = {
  chatId: string;
  savedAt: number;
};

function routeKey(mode: ChatMode | string, targetId: string): string {
  return `${String(mode).trim()}:${String(targetId).trim()}`;
}

function storageKey(userId: string, key: string): string {
  return `${PREFIX}${userId.trim()}:${key}`;
}

const byRoute = new Map<string, ChatRouteSnapshot>();

function memoryKey(userId: string, key: string): string {
  return `${userId.trim()}:${key}`;
}

/** Instant chatId for a route — avoids blank flash while context API resolves. */
export function readChatRouteMemoryCache(
  userId: string,
  mode: ChatMode | string,
  targetId: string
): ChatRouteSnapshot | null {
  const uid = userId.trim();
  const key = routeKey(mode, targetId);
  if (!uid || !key || key === ':') return null;
  return byRoute.get(memoryKey(uid, key)) ?? null;
}

export async function loadChatRouteSnapshot(
  userId: string,
  mode: ChatMode | string,
  targetId: string
): Promise<ChatRouteSnapshot | null> {
  const mem = readChatRouteMemoryCache(userId, mode, targetId);
  if (mem) return mem;

  const uid = userId.trim();
  const key = routeKey(mode, targetId);
  if (!uid || !key || key === ':') return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid, key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChatRouteSnapshot>;
    const chatId = typeof parsed.chatId === 'string' ? parsed.chatId.trim() : '';
    if (!chatId) return null;
    const snapshot = { chatId, savedAt: Number(parsed.savedAt) || 0 };
    byRoute.set(memoryKey(uid, key), snapshot);
    return snapshot;
  } catch {
    return null;
  }
}

export function writeChatRouteMemoryCache(
  userId: string,
  mode: ChatMode | string,
  targetId: string,
  chatId: string
): void {
  const uid = userId.trim();
  const cid = chatId.trim();
  const key = routeKey(mode, targetId);
  if (!uid || !cid || !key || key === ':') return;
  const snapshot = { chatId: cid, savedAt: Date.now() };
  byRoute.set(memoryKey(uid, key), snapshot);
  void AsyncStorage.setItem(storageKey(uid, key), JSON.stringify(snapshot)).catch(() => {});
}

/** Best-effort chatId before the context API returns (memory route cache + group chat id routes). */
export function resolveChatIdForRoute(
  userId: string | null | undefined,
  mode: ChatMode | string,
  targetId: string
): string | null {
  const tid = String(targetId || '').trim();
  if (!tid) return null;
  const uid = String(userId || '').trim();
  if (uid) {
    const cached = readChatRouteMemoryCache(uid, mode, tid);
    if (cached?.chatId) return cached.chatId;
  }
  // Chats list opens groups with `group:<chatId>` → routeTarget is already the chat id.
  if (String(mode).trim() === 'group') return tid;
  return null;
}

/** Seed route → chatId map from the chats list snapshot (instant open after cold boot). */
export function seedChatRouteCacheFromChatsList(userId: string, list: ChatsListSnapshot): void {
  const uid = userId.trim();
  if (!uid) return;
  for (const c of list.joinedCircles) {
    const chatId = String(c.chatId || '').trim();
    if (!chatId) continue;
    const slug = String(c.slug || '').trim();
    const circleId = String(c.circleId || '').trim();
    if (slug) writeChatRouteMemoryCache(uid, 'circle', slug, chatId);
    if (circleId && circleId !== slug) writeChatRouteMemoryCache(uid, 'circle', circleId, chatId);
  }
  for (const g of list.userGroups) {
    const chatId = String(g.chatId || '').trim();
    if (!chatId) continue;
    writeChatRouteMemoryCache(uid, 'group', chatId, chatId);
    const groupId = String(g.groupId || '').trim();
    if (groupId && groupId !== chatId) writeChatRouteMemoryCache(uid, 'group', groupId, chatId);
  }
  for (const dm of list.privateChats) {
    const chatId = String(dm.chatId || '').trim();
    const peerId = String(dm.peerUserId || '').trim();
    if (chatId && peerId) writeChatRouteMemoryCache(uid, 'dm', peerId, chatId);
  }
}

/** Load persisted route snapshots into memory at boot. */
export async function hydrateChatRouteMemoryCache(userId: string): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  try {
    const keys = await AsyncStorage.getAllKeys();
    const prefix = `${PREFIX}${uid}:`;
    const routeKeys = keys.filter((k) => k.startsWith(prefix));
    await Promise.all(
      routeKeys.map(async (fullKey) => {
        try {
          const raw = await AsyncStorage.getItem(fullKey);
          if (!raw) return;
          const parsed = JSON.parse(raw) as Partial<ChatRouteSnapshot>;
          const chatId = typeof parsed.chatId === 'string' ? parsed.chatId.trim() : '';
          if (!chatId) return;
          const routePart = fullKey.slice(prefix.length);
          const colon = routePart.indexOf(':');
          if (colon <= 0) return;
          const mode = routePart.slice(0, colon);
          const targetId = routePart.slice(colon + 1);
          if (!mode || !targetId) return;
          byRoute.set(memoryKey(uid, routePart), {
            chatId,
            savedAt: Number(parsed.savedAt) || 0,
          });
        } catch {
          /* ignore */
        }
      })
    );
  } catch {
    /* ignore */
  }
}
