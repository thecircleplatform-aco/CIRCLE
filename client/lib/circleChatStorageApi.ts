import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type CircleChatStorageSummary = {
  mediaTotal: number;
  mediaImages: number;
  mediaVideos: number;
  voice: number;
  music: number;
  files: number;
  links: number;
};

export async function fetchMyStorageSummaryInChat(
  userId: string,
  chatId: string
): Promise<CircleChatStorageSummary> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/my-storage-summary`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'chat_storage_summary');
  if (res.status === 403) {
    const err = new Error('forbidden');
    (err as { code?: string }).code = 'FORBIDDEN';
    throw err;
  }
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `storage_summary HTTP ${res.status}`)
    );
  }
  return {
    mediaTotal: Math.max(0, Math.floor(Number(data.mediaTotal ?? data.media_total ?? 0))),
    mediaImages: Math.max(0, Math.floor(Number(data.mediaImages ?? data.media_images ?? 0))),
    mediaVideos: Math.max(0, Math.floor(Number(data.mediaVideos ?? data.media_videos ?? 0))),
    voice: Math.max(0, Math.floor(Number(data.voice ?? 0))),
    music: Math.max(0, Math.floor(Number(data.music ?? 0))),
    files: Math.max(0, Math.floor(Number(data.files ?? 0))),
    links: Math.max(0, Math.floor(Number(data.links ?? 0))),
  };
}
