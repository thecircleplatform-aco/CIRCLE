import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import { isExpoGo } from './webVisualSafe';
import { registerExpoPushToken, unregisterExpoPushToken } from './pushApi';
import { emitChatOpenFromPush } from './pushNavigationBus';
import { emitPushReply } from './pushReplyBus';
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
  const scope = d.scope;
  if (scope !== 'chat_message' && scope !== 'private_circle_mention' && scope !== 'private_circle_event' && scope !== 'private_circle_voice') {
    return null;
  }
  let mode: ParsedChatRoute['mode'] | null = null;
  if (d.chatMode === 'dm') mode = 'dm';
  else if (d.chatMode === 'circle') mode = 'circle';
  else if (d.chatMode === 'group') mode = 'group';
  else if (d.chatMode === 'privateCircle') mode = 'privateCircle';
  let targetId = typeof d.targetId === 'string' ? d.targetId.trim() : '';
  if (mode === 'privateCircle' && targetId.startsWith('private-circle:')) {
    targetId = targetId.slice('private-circle:'.length);
  }
  if (!mode || targetId.length < 1) return null;
  return { mode, targetId };
}

/** Native only: notification tap → open chat via `setChatOpenFromPushListener` in `App.js`. */
export function startCirclePushListeners(): () => void {
  if (Platform.OS === 'web' || isExpoGo()) return () => {};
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

  void Notifications.setNotificationCategoryAsync('CHAT_REPLY', [
    {
      identifier: 'reply',
      buttonTitle: 'Reply',
      textInput: { submitButtonTitle: 'Send', placeholder: 'Message…' },
      options: { opensAppToForeground: true },
    },
  ]).catch(() => {});

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data;
    const actionId = response.actionIdentifier;
    const userText =
      response.userText?.trim() ||
      (response as { notification?: { request?: { content?: { userText?: string } } } }).notification?.request
        ?.content?.userText?.trim() ||
      '';

    if (actionId === 'reply' && userText) {
      const chatId = data && typeof data === 'object' && typeof (data as { chatId?: string }).chatId === 'string'
        ? String((data as { chatId: string }).chatId)
        : '';
      if (chatId) {
        emitPushReply({ chatId, text: userText.slice(0, 4000) });
        return;
      }
    }

    const route = parseChatRouteFromPushData(data);
    if (route) emitChatOpenFromPush(route);
  });
  return () => {
    sub.remove();
  };
}

function readProjectId(obj: unknown): string | undefined {
  if (!obj || typeof obj !== 'object') return undefined;
  const eas = (obj as { eas?: { projectId?: unknown } }).eas;
  const id = eas?.projectId;
  if (typeof id === 'string' && id.trim()) return id.trim();
  return undefined;
}

function resolveExpoProjectId(): string | undefined {
  const fromExtra = readProjectId(Constants.expoConfig?.extra);
  if (fromExtra) return fromExtra;
  const eas = (Constants as { easConfig?: { projectId?: string } }).easConfig;
  if (typeof eas?.projectId === 'string' && eas.projectId.trim()) return eas.projectId.trim();
  const manifestExtra = (Constants as { manifest?: { extra?: unknown } }).manifest?.extra;
  const fromManifest = readProjectId(manifestExtra);
  if (fromManifest) return fromManifest;
  const m2extra = (Constants as { manifest2?: { extra?: Record<string, unknown> } }).manifest2?.extra;
  if (m2extra && typeof m2extra === 'object') {
    const topEas = m2extra.eas;
    if (topEas && typeof topEas === 'object' && 'projectId' in topEas) {
      const id = (topEas as { projectId?: unknown }).projectId;
      if (typeof id === 'string' && id.trim()) return id.trim();
    }
    const client = m2extra.expoClient as { extra?: unknown } | undefined;
    const fromM2client = readProjectId(client?.extra);
    if (fromM2client) return fromM2client;
  }
  return undefined;
}

/**
 * Registers the device Expo push token with the Circle API (native only).
 * Requires `extra.eas.projectId` in the shipped app config (commit it under `expo.extra.eas.projectId` in app.json for store builds; env overrides are optional).
 */
export async function syncExpoPushTokenWithServer(accessToken: string): Promise<void> {
  if (Platform.OS === 'web' || isExpoGo() || !accessToken.trim()) return;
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
      '[push] Missing Expo projectId — push tokens cannot be created. Add `expo.extra.eas.projectId` in app.json (Expo dashboard → Project settings → Project ID), or set EAS_PROJECT_ID / EXPO_PUBLIC_EAS_PROJECT_ID in client/.env, then rebuild the dev client / store app.'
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
    const code = e && typeof e === 'object' && 'code' in e ? String((e as { code?: string }).code) : '';
    const msg = e instanceof Error ? e.message : String(e);
    console.warn('[push] register failed', code ? `${code} ` : '', msg);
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
  if (Platform.OS === 'web' || isExpoGo()) return base;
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
