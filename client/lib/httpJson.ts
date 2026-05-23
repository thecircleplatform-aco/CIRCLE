const DEFAULT_FETCH_MS = 28_000;

export function isNetworkFetchError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    /network request failed/i.test(msg) ||
    /failed to fetch/i.test(msg) ||
    /unexpected end of stream/i.test(msg) ||
    /EOFException/i.test(msg) ||
    /timeout/i.test(msg) ||
    /aborted/i.test(msg)
  );
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = DEFAULT_FETCH_MS
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: ctrl.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`fetch_timeout_${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function readJsonObjectSafe(
  res: Response,
  context: string
): Promise<Record<string, unknown>> {
  let text = '';
  try {
    text = await res.text();
  } catch (err) {
    const url = (res as unknown as { url?: string }).url;
    const urlPart = typeof url === 'string' && url ? ` url=${url}` : '';
    throw new Error(
      `${context}_empty_response: status=${res.status}${urlPart} ${isNetworkFetchError(err) ? 'network' : ''} ${err instanceof Error ? err.message : String(err)}`
    );
  }
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const preview = text.slice(0, 80).replace(/\s+/g, ' ');
    const url = (res as unknown as { url?: string }).url;
    const urlPart = typeof url === 'string' && url ? ` url=${url}` : '';
    throw new Error(
      `${context}_non_json_response: status=${res.status}${urlPart} received "${preview}". Check your API base URL (Fly vs localhost).`
    );
  }
}
