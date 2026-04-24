import Constants from 'expo-constants';
import * as Localization from 'expo-localization';
import { Platform } from 'react-native';

import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { getMemoryAccessToken, sessionHeaders } from './circleSession';
import { readJsonObjectSafe } from './httpJson';

function guessDeviceClass(): 'mobile' | 'tablet' | 'desktop' | 'unknown' {
  if (Platform.OS === 'web') return 'desktop';
  if (Platform.OS === 'ios' || Platform.OS === 'android') return 'mobile';
  return 'unknown';
}

function guessClientPlatform(): 'ios' | 'android' | 'web' | 'unknown' {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'web') return 'web';
  return 'unknown';
}

/**
 * Best-effort client telemetry after login / session (throttled server-side).
 */
export async function postDeviceObservationBestEffort(
  userId: string | null | undefined,
  extra?: { countryHint?: string | null }
): Promise<void> {
  const uid = String(userId || '').trim();
  if (!uid || !getMemoryAccessToken()) return;
  const locale = Localization.getLocales?.()?.[0]?.languageTag || Localization.locale;
  const body = {
    clientPlatform: guessClientPlatform(),
    deviceClass: guessDeviceClass(),
    localeOrLang: typeof locale === 'string' ? locale.slice(0, 64) : undefined,
    countryHint: extra?.countryHint != null ? String(extra.countryHint).trim().slice(0, 96) : undefined,
    appVersion:
      (typeof Constants.expoConfig?.version === 'string' && Constants.expoConfig.version) ||
      (Constants.nativeAppVersion != null ? String(Constants.nativeAppVersion) : undefined),
    meta: {
      platform: Platform.OS,
      ...(Platform.OS === 'web' && typeof navigator !== 'undefined'
        ? { userAgent: String(navigator.userAgent || '').slice(0, 280) }
        : {}),
    },
  };
  const primary = circleApiBaseUrl();
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  for (const api of bases) {
    try {
      const res = await fetch(`${api}/api/auth/device-observation`, {
        method: 'POST',
        headers: sessionHeaders(uid),
        body: JSON.stringify(body),
      });
      await readJsonObjectSafe(res, 'device_observation');
      if (res.ok) return;
      const code = res.status === 429 ? 'rate_limited' : '';
      if (code === 'rate_limited') return;
    } catch {
      /* try next base */
    }
  }
}
