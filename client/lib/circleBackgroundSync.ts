import * as TaskManager from 'expo-task-manager';
import * as BackgroundFetch from 'expo-background-fetch';
import { Platform } from 'react-native';

import { circleApiBaseUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';
import { useMessageOutboxStore } from './messageOutbox';

export const CIRCLE_BACKGROUND_SYNC_TASK = 'circle-background-message-sync';

if (Platform.OS !== 'web') {
  TaskManager.defineTask(CIRCLE_BACKGROUND_SYNC_TASK, async () => {
    try {
      const store = useMessageOutboxStore.getState();
      if (!store.hydrated) await store.hydrate();
      const items = [...store.items];
      if (!items.length) return BackgroundFetch.BackgroundFetchResult.NoData;

      const headers = await sessionHeaders();
      if (!headers.Authorization) return BackgroundFetch.BackgroundFetchResult.Failed;

      let sent = 0;
      for (const item of items) {
        if (item.attempts >= 8) continue;
        try {
          const res = await fetch(`${circleApiBaseUrl()}/api/chats/${encodeURIComponent(item.chatId)}/messages`, {
            method: 'POST',
            headers: { ...headers, 'Content-Type': 'application/json' },
            body: JSON.stringify(item.body),
          });
          if (res.ok) {
            await store.remove(item.id);
            sent += 1;
          } else {
            await store.bumpAttempt(item.id);
          }
        } catch {
          await store.bumpAttempt(item.id);
        }
      }
      return sent > 0
        ? BackgroundFetch.BackgroundFetchResult.NewData
        : BackgroundFetch.BackgroundFetchResult.NoData;
    } catch {
      return BackgroundFetch.BackgroundFetchResult.Failed;
    }
  });
}

export async function registerCircleBackgroundSync(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const status = await BackgroundFetch.getStatusAsync();
    if (status === BackgroundFetch.BackgroundFetchStatus.Restricted) return;
    const registered = await TaskManager.isTaskRegisteredAsync(CIRCLE_BACKGROUND_SYNC_TASK);
    if (!registered) {
      await BackgroundFetch.registerTaskAsync(CIRCLE_BACKGROUND_SYNC_TASK, {
        minimumInterval: 15 * 60,
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
  } catch (e) {
    console.warn('[background-sync] register failed', e instanceof Error ? e.message : e);
  }
}

export async function flushMessageOutbox(accessToken: string): Promise<number> {
  const store = useMessageOutboxStore.getState();
  if (!store.hydrated) await store.hydrate();
  if (!accessToken.trim() || !store.items.length) return 0;

  const headers = await sessionHeaders();
  let sent = 0;
  for (const item of [...store.items]) {
    if (item.attempts >= 8) continue;
    try {
      const res = await fetch(`${circleApiBaseUrl()}/api/chats/${encodeURIComponent(item.chatId)}/messages`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(item.body),
      });
      if (res.ok) {
        await store.remove(item.id);
        sent += 1;
      } else {
        await store.bumpAttempt(item.id);
      }
    } catch {
      await store.bumpAttempt(item.id);
    }
  }
  return sent;
}
