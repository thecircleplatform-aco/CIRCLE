import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';

function friendlyTranslateError(status: number, rawError?: string, reason?: string): string {
  const err = (rawError || '').trim();
  if (err === 'translate_not_configured') {
    return 'Translation is not enabled on the server yet. Add DEEPSEEK_API_KEY on Fly.io and redeploy.';
  }
  if (err === 'translate_bad_key') {
    return 'The DeepSeek API key on the server is missing or invalid. On Fly: fly secrets set DEEPSEEK_API_KEY=sk-your-key (no quotes or spaces). Get a key at https://platform.deepseek.com/ then redeploy.';
  }
  if (err === 'translate_failed') {
    return reason
      ? `Translation failed (${reason}). Try again later.`
      : 'Translation failed upstream. Try again later.';
  }
  if (err === 'bad_request') {
    return 'Translation request was invalid.';
  }
  if (status === 401 || status === 403) {
    return 'Translation refused: sign in again or check your session.';
  }
  if (status >= 500) {
    return `Translation service error (HTTP ${status}).`;
  }
  return err || `Translation failed (HTTP ${status}).`;
}

export async function translateText(
  userId: string,
  text: string,
  targetLang: string,
  opts?: { autoBulk?: boolean }
): Promise<{ translatedText: string; detectedSourceLanguage?: string | null }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/translate`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ text, targetLang, autoBulk: opts?.autoBulk === true }),
  });
  const raw = await res.text();
  let data: {
    ok?: boolean;
    translatedText?: string;
    detectedSourceLanguage?: string | null;
    error?: string;
    reason?: string;
  } = {};
  try {
    data = raw.trim() ? (JSON.parse(raw) as typeof data) : {};
  } catch {
    throw new Error(
      `Translation returned non-JSON (HTTP ${res.status}). Check EXPO_PUBLIC_CIRCLE_API_URL points at your Circle API on Fly.`
    );
  }
  if (!res.ok) {
    throw new Error(friendlyTranslateError(res.status, data.error, data.reason));
  }
  if (typeof data.translatedText !== 'string') {
    throw new Error('No translation in response');
  }
  return {
    translatedText: data.translatedText,
    detectedSourceLanguage:
      typeof data.detectedSourceLanguage === 'string' ? data.detectedSourceLanguage : null,
  };
}

export type TranslateBatchItem = { id: string; text: string };
export type TranslateBatchResult = {
  id: string;
  translatedText: string;
  detectedSourceLanguage?: string | null;
};

export async function translateTextBatch(
  userId: string,
  items: TranslateBatchItem[],
  targetLang: string
): Promise<{ results: TranslateBatchResult[]; targetLang: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/translate/batch`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ items, targetLang, autoBulk: true }),
  });
  const raw = await res.text();
  let data: {
    ok?: boolean;
    results?: TranslateBatchResult[];
    targetLang?: string;
    error?: string;
    reason?: string;
  } = {};
  try {
    data = raw.trim() ? (JSON.parse(raw) as typeof data) : {};
  } catch {
    throw new Error(`Translation batch returned non-JSON (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    throw new Error(friendlyTranslateError(res.status, data.error, data.reason));
  }
  return {
    results: Array.isArray(data.results) ? data.results : [],
    targetLang: typeof data.targetLang === 'string' ? data.targetLang : targetLang,
  };
}
