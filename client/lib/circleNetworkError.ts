import { Platform } from 'react-native';

import { circleApiBaseUrl, showCircleApiDevHintsInUi } from './circleApiEnv';

/**
 * Turns browser/native low-level fetch failures into actionable UI copy (CORS vs wrong API vs offline).
 */
export function humanizeCircleFetchError(e: unknown, t: (key: string) => string): string {
  const m = e instanceof Error ? e.message : String(e);
  const isNet = /failed to fetch|network request failed|load failed|networkerror/i.test(m);
  if (!isNet) return m;

  const devHints = showCircleApiDevHintsInUi();

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (window.location.hostname === '127.0.0.1') {
      const port = window.location.port || '8003';
      return t('errors.network.webUseLocalhost').replace(/\{port\}/g, port);
    }
    if (devHints) {
      return `${t('errors.network.webCouldNotReach')} (${circleApiBaseUrl()}). ${t('errors.network.webDevActions')}`;
    }
    return t('errors.network.webProd');
  }

  if (devHints) {
    return `${t('errors.network.nativeCouldNotReach')} (${circleApiBaseUrl()}). ${t('errors.network.nativeDevActions')}`;
  }
  return t('errors.network.nativeProd');
}
