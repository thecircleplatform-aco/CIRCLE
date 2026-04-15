export async function readJsonObjectSafe(
  res: Response,
  context: string
): Promise<Record<string, unknown>> {
  const text = await res.text();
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
