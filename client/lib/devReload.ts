import { NativeModules, Platform } from 'react-native';

import { shutdownExpoAvBeforeHostDestroy } from './safeExpoAudio';

function invokeNativeReload(): void {
  try {
    const DS = NativeModules.DevSettings as { reload?: () => void } | undefined;
    if (typeof DS?.reload === 'function') {
      DS.reload();
      return;
    }
  } catch {
    /* native module optional */
  }

  if (Platform.OS === 'android') {
    try {
      const DevMenu = NativeModules.ExpoDevMenu as { reload?: () => void } | undefined;
      if (typeof DevMenu?.reload === 'function') {
        DevMenu.reload();
        return;
      }
    } catch {
      /* ignore */
    }
  }

  try {
    const { openMenu } = require('expo-dev-client') as { openMenu?: () => void };
    openMenu?.();
  } catch {
    /* expo-dev-client not available (release APK) */
  }
}

/** Reload the JS bundle (dev client / Metro). Falls back to opening the Expo dev menu. */
export function reloadJsBundle(): void {
  if (Platform.OS === 'web') {
    invokeNativeReload();
    return;
  }
  void shutdownExpoAvBeforeHostDestroy()
    .then(() => new Promise((r) => setTimeout(r, 80)))
    .then(invokeNativeReload)
    .catch(() => invokeNativeReload());
}
