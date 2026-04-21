import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';

export type TranslationPrefs = {
  targetLang: string;
  autoTranslateEnabled: boolean;
};

export async function fetchTranslationPrefs(userId: string): Promise<TranslationPrefs> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/translation/preferences`, {
    headers: sessionHeaders(userId),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `prefs HTTP ${res.status}`)
    );
  }
  return {
    targetLang: String(data.targetLang ?? 'en'),
    autoTranslateEnabled: Boolean(data.autoTranslateEnabled),
  };
}

export async function saveTranslationPrefs(
  userId: string,
  body: TranslationPrefs
): Promise<TranslationPrefs> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/translation/preferences`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `prefs HTTP ${res.status}`)
    );
  }
  return {
    targetLang: String(data.targetLang ?? body.targetLang),
    autoTranslateEnabled: Boolean(data.autoTranslateEnabled),
  };
}
