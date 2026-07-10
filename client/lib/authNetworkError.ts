import { Platform } from 'react-native';

import {
  isAdminDesktopApp,
  isAdminDesktopWeb,
  isCircleDesktopWeb,
  isNativeDesktopWeb,
  showCircleApiDevHintsInUi,
} from './circleApiEnv';

/** Actionable copy when login/auth hits network_unreachable. */
export function authLoginNetworkErrorMessage(t: (key: string) => string): string {
  if (isNativeDesktopWeb() || isAdminDesktopApp() || isAdminDesktopWeb() || isCircleDesktopWeb()) {
    return t('auth.login.error.networkDesktop');
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = String(window.location.hostname || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') {
      return t('auth.login.error.networkDesktop');
    }
  }

  if (showCircleApiDevHintsInUi()) {
    const port =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.port || '8005'
        : '8005';
    return t('auth.login.error.networkDev').replace(/\{port\}/g, port);
  }

  return t('auth.login.error.networkProd');
}
