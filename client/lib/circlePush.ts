import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { registerExpoPushToken, unregisterExpoPushToken } from './pushApi';
import { emitChatOpenFromPush } from './pushNavigationBus';
import type { ParsedChatRoute } from './chatRoute';

let lastRegisteredExpoToken: string | null = null;

export type PushDebugSnapshot = {
  platform: string;
  isWeb: boolean;
  isDevice: boolean;
  permissionStatus: string;
  projectId: string | null;
  expoPushToken: string | null;
  lastRegisteredExpoToken: string | null;
};

function parseChatRouteFromPushData(data: unknown): ParsedChatRoute | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.scope !== 'chat_message') return null;
  const mode = d.chatMode === 'dm' ? 'dm' : d.chatMode === 'circle' ? 'circle' : null;
  const targetId = typeof d.targetId === 'string' ? d.targetId.trim() : '';
  if (!mode || targetId.length < 1) return null;
  return { mode, targetId };
}

/** Native only: notification tap → open chat via `setChatOpenFromPushListener` in `App.js`. */
export function startCirclePushListeners(): () => void {
  if (Platform.OS === 'web') return () => {};
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications') as typeof import('expo-notifications');

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data;
    const route = parseChatRouteFromPushData(data);
    if (route) emitChatOpenFromPush(route);
  });
  return () => {
    sub.remove();
  };
}

function resolveExpoProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const fromExtra = extra?.eas?.projectId;
  if (typeof fromExtra === 'string' && fromExtra.trim()) return fromExtra.trim();
  const eas = (Constants as { easConfig?: { projectId?: string } }).easConfig;
  if (typeof eas?.projectId === 'string' && eas.projectId.trim()) return eas.projectId.trim();
  const manifestExtra = (Constants as { manifest?: { extra?: { eas?: { projectId?: string } } } }).manifest?.extra;
  const fromManifest = manifestExtra?.eas?.projectId;
  if (typeof fromManifest === 'string' && fromManifest.trim()) return fromManifest.trim();
  return undefined;
}

/**
 * Registers the device Expo push token with the Circle API (native only).
 * Requires `extra.eas.projectId` in the shipped app config (commit it under `expo.extra.eas.projectId` in app.json for store builds; env overrides are optional).
 */
export async function syncExpoPushTokenWithServer(accessToken: string): Promise<void> {
  if (Platform.OS === 'web' || !accessToken.trim()) return;
  if (!Device.isDevice) return;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications') as typeof import('expo-notifications');

  const { status: existing } = await Notifications.getPermissionsAsync();
  let final = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    final = status;
  }
  if (final !== 'granted') return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const projectId = resolveExpoProjectId();
  if (!projectId) {
    console.warn(
      '[push] No EAS projectId in app config; add `expo.extra.eas.projectId` in app.json (Expo project UUID) or set EAS_PROJECT_ID for dev builds.'
    );
    return;
  }

  try {
    const pushToken = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = pushToken.data;
    if (!expoPushToken) return;
    await registerExpoPushToken(accessToken, expoPushToken, Platform.OS);
    lastRegisteredExpoToken = expoPushToken;
  } catch (e) {
    console.warn('[push] register', e instanceof Error ? e.message : e);
  }
}

/** Best-effort: remove this device token before local session is cleared. */
export async function clearRegisteredPushFromServer(accessToken: string | null): Promise<void> {
  if (Platform.OS === 'web' || !accessToken?.trim() || !lastRegisteredExpoToken) return;
  const token = lastRegisteredExpoToken;
  lastRegisteredExpoToken = null;
  try {
    await unregisterExpoPushToken(accessToken, token);
  } catch {
    /* ignore */
  }
}

export async function readPushDebugSnapshot(): Promise<PushDebugSnapshot> {
  const base: PushDebugSnapshot = {
    platform: Platform.OS,
    isWeb: Platform.OS === 'web',
    isDevice: Device.isDevice,
    permissionStatus: 'unavailable',
    projectId: resolveExpoProjectId() ?? null,
    expoPushToken: null,
    lastRegisteredExpoToken,
  };
  if (Platform.OS === 'web') return base;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Notifications = require('expo-notifications') as typeof import('expo-notifications');
  try {
    const perms = await Notifications.getPermissionsAsync();
    base.permissionStatus = perms.status;
  } catch (e) {
    base.permissionStatus = `error:${e instanceof Error ? e.message : String(e)}`;
  }
  if (!base.isDevice || !base.projectId) return base;
  try {
    const token = await Notifications.getExpoPushTokenAsync({ projectId: base.projectId });
    base.expoPushToken = token.data || null;
  } catch {
    // Snapshot remains useful without token.
  }
  return base;
}
