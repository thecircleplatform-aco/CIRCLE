import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { isNetworkFetchError } from './httpJson';
import { withChatApiAuthRetry } from './circleSession';

function isRetryableApiError(err: unknown): boolean {
  if (isNetworkFetchError(err)) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /HTTP (404|501|502|503)\b/.test(msg) || /non_json_response/.test(msg);
}

/** Try local API hosts when the primary base is unreachable or missing routes. */
export async function withCircleApiLocalFallback<T>(run: (baseUrl: string) => Promise<T>): Promise<T> {
  const primary = circleApiBaseUrl();
  try {
    return await withChatApiAuthRetry(() => run(primary));
  } catch (e) {
    if (!isRetryableApiError(e)) throw e;
    for (const candidate of localCircleApiFallbackCandidates(primary)) {
      try {
        return await withChatApiAuthRetry(() => run(candidate));
      } catch {
        /* try next local host */
      }
    }
    throw e;
  }
}
