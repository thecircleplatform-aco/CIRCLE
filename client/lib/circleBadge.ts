import { Platform } from 'react-native';

import { getTotalUnreadCount, useNotificationStore } from '../hooks/useNotificationStore';

let Notifications: typeof import('expo-notifications') | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
  } catch {
    Notifications = null;
  }
}

export async function syncAppIconBadgeCount(count?: number): Promise<void> {
  if (Platform.OS === 'web' || !Notifications) return;
  const n = typeof count === 'number' ? Math.max(0, Math.floor(count)) : getTotalUnreadCount();
  try {
    await Notifications.setBadgeCountAsync(n);
  } catch {
    /* ignore — some launchers ignore badges */
  }
}

export function startBadgeCountSync(): () => void {
  if (Platform.OS === 'web') return () => {};
  void syncAppIconBadgeCount();
  return useNotificationStore.subscribe((state, prev) => {
    const a =
      Object.values(state.unreadCircleChats).reduce((s, v) => s + v, 0) +
      Object.values(state.unreadPrivateChats).reduce((s, v) => s + v, 0) +
      Object.values(state.unreadGroupChats).reduce((s, v) => s + v, 0);
    const b =
      Object.values(prev.unreadCircleChats).reduce((s, v) => s + v, 0) +
      Object.values(prev.unreadPrivateChats).reduce((s, v) => s + v, 0) +
      Object.values(prev.unreadGroupChats).reduce((s, v) => s + v, 0);
    if (a !== b) void syncAppIconBadgeCount(a);
  });
}
