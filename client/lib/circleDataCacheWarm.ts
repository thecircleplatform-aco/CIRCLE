import { hydrateChatMessagesMemoryCache } from './chatMessagesStorage';
import {
  hydrateChatRouteMemoryCache,
  seedChatRouteCacheFromChatsList,
} from './chatRouteStorage';
import { hydrateChatsListMemoryCache } from './chatsListStorage';
import { warmExploreDiscoverCache } from './exploreDiscoverCache';

/**
 * Preload local snapshots into memory at boot so chats/messages render instantly
 * (including offline) without waiting on AsyncStorage per screen.
 */
export function warmCircleDataCache(userId: string): void {
  const uid = userId.trim();
  if (!uid) return;
  warmExploreDiscoverCache(uid);
  void hydrateChatRouteMemoryCache(uid);
  void hydrateChatsListMemoryCache(uid).then((list) => {
    if (list) seedChatRouteCacheFromChatsList(uid, list);
  });
  void hydrateChatMessagesMemoryCache(uid);
}
