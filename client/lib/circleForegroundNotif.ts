import { Platform } from 'react-native';

import type { ParsedChatRoute } from './chatRoute';

export type ForegroundNotifPayload = {
  title: string;
  body: string;
  route?: ParsedChatRoute | null;
};

let Notifications: typeof import('expo-notifications') | null = null;
if (Platform.OS !== 'web') {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
  } catch {
    Notifications = null;
  }
}

/** Show a local notification when the app is foregrounded (banner in notification shade). */
export async function showForegroundChatNotification(payload: ForegroundNotifPayload): Promise<void> {
  if (Platform.OS === 'web' || !Notifications) return;
  try {
    const perms = await Notifications.getPermissionsAsync();
    if (perms.status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: payload.title.slice(0, 80),
        body: payload.body.slice(0, 180),
        sound: 'default',
        data: payload.route
          ? {
              scope: 'chat_message',
              chatMode: payload.route.mode,
              targetId: payload.route.targetId,
            }
          : {},
      },
      trigger: null,
    });
  } catch {
    /* ignore */
  }
}
