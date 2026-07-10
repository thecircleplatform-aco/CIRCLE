import { Platform } from 'react-native';

import { circleApiBaseUrl, isCircleDesktopWeb } from '../circleApiEnv';
import { emitChatOpenFromPush } from '../pushNavigationBus';
import type { ParsedChatRoute } from '../chatRoute';

export type WebPushCategory = 'chat' | 'mention' | 'circle' | 'call' | 'ai' | 'admin';

export type WebPushPrefs = {
  enabled: boolean;
  silent: boolean;
  categories: Record<WebPushCategory, boolean>;
  permissionAsked: boolean;
};

const PREFS_KEY = 'circle.web.push.prefs';

const DEFAULT_PREFS: WebPushPrefs = {
  enabled: true,
  silent: false,
  categories: {
    chat: true,
    mention: true,
    circle: true,
    call: true,
    ai: true,
    admin: true,
  },
  permissionAsked: false,
};

function readPrefs(): WebPushPrefs {
  if (typeof localStorage === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as WebPushPrefs) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function writePrefs(prefs: WebPushPrefs) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

export function getWebPushPrefs(): WebPushPrefs {
  return readPrefs();
}

export function saveWebPushPrefs(partial: Partial<WebPushPrefs>): WebPushPrefs {
  const next = { ...readPrefs(), ...partial };
  writePrefs(next);
  return next;
}

export function getVapidPublicKey(): string | null {
  const key =
    (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY) ||
    (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_VAPID_PUBLIC_KEY) ||
    '';
  const trimmed = String(key || '').trim();
  return trimmed.length > 10 ? trimmed : null;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) out[i] = raw.charCodeAt(i);
  return out;
}

function parseRouteFromPayload(data: Record<string, unknown> | null): ParsedChatRoute | null {
  if (!data) return null;
  const scope = data.scope;
  if (scope !== 'chat_message' && scope !== 'private_circle_mention' && scope !== 'private_circle_event' && scope !== 'private_circle_voice') {
    return null;
  }
  let mode: ParsedChatRoute['mode'] | null = null;
  if (data.chatMode === 'dm') mode = 'dm';
  else if (data.chatMode === 'circle') mode = 'circle';
  else if (data.chatMode === 'group') mode = 'group';
  else if (data.chatMode === 'privateCircle') mode = 'privateCircle';
  let targetId = typeof data.targetId === 'string' ? data.targetId.trim() : '';
  if (mode === 'privateCircle' && targetId.startsWith('private-circle:')) {
    targetId = targetId.slice('private-circle:'.length);
  }
  if (!mode || !targetId) return null;
  return { mode, targetId };
}

export async function registerWebPushSubscription(accessToken: string): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }

  const vapid = getVapidPublicKey();
  if (!vapid) {
    console.warn('[web-push] Missing EXPO_PUBLIC_WEB_PUSH_VAPID_PUBLIC_KEY — subscription skipped');
    return false;
  }

  const prefs = readPrefs();
  if (!prefs.enabled) return false;

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
    saveWebPushPrefs({ permissionAsked: true });
  }
  if (permission !== 'granted') return false;

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid),
    });
  }

  const body = {
    subscription: sub.toJSON(),
    platform: 'web',
    categories: prefs.categories,
    silent: prefs.silent,
  };

  const res = await fetch(`${circleApiBaseUrl()}/api/push/web-subscription`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const t = await res.text().catch(() => '');
    console.warn('[web-push] register failed', t || res.status);
    return false;
  }
  return true;
}

export async function unregisterWebPushSubscription(accessToken: string): Promise<void> {
  if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return;
  // WebView2 desktop shell: serviceWorker.ready can hang indefinitely.
  if (isCircleDesktopWeb()) return;
  try {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error('sw_ready_timeout')), 2500);
      }),
    ]);
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (accessToken?.trim()) {
      await fetch(`${circleApiBaseUrl()}/api/push/web-subscription`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ endpoint }),
      });
    }
  } catch (e) {
    console.warn('[web-push] unregister', e);
  }
}

/** Listen for SW postMessage navigation + notificationclick is handled in sw.js */
export function startWebPushNavigationBridge(): () => void {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  const onMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; payload?: Record<string, unknown> } | null;
    if (!data || data.type !== 'circle-push-open') return;
    const route = parseRouteFromPayload(data.payload ?? null);
    if (route) emitChatOpenFromPush(route);
  };

  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}

export function shouldShowWebPushOnboarding(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  const prefs = readPrefs();
  if (prefs.permissionAsked) return false;
  return Notification.permission === 'default';
}
