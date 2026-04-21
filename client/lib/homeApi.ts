import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import type { DiscoverCircle } from './circleSpacesApi';
import { readJsonObjectSafe } from './httpJson';

export type HomeFeedItem = {
  id: string;
  title: string;
  subtitle: string | null;
  kind: 'post' | 'video';
  mediaUrl: string | null;
  circleSlug: string;
  createdAt: number;
  score: number;
};

export type HomeResponse = {
  mode: 'for_you' | 'following';
  feed: HomeFeedItem[];
  recommendedCircles: DiscoverCircle[];
  notifications: Array<{
    id: string;
    kind: string;
    title: string;
    body: string | null;
    isRead: boolean;
    createdAt: number;
  }>;
};

export async function fetchHomeApi(
  userId: string,
  mode: 'for_you' | 'following'
): Promise<HomeResponse> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams({ mode, limit: '20' });
  const res = await fetch(`${api}/api/home?${params.toString()}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'home');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `home HTTP ${res.status}`)
    );
  }
  const feedRows = Array.isArray(data.feed) ? data.feed : [];
  const modules = (data.modules as Record<string, unknown> | undefined) ?? {};
  const circlesRows = Array.isArray(modules.recommendedCircles) ? modules.recommendedCircles : [];
  const notificationRows = Array.isArray(modules.notifications) ? modules.notifications : [];

  return {
    mode,
    feed: feedRows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id ?? ''),
        title: String(row.title ?? ''),
        subtitle: row.subtitle != null ? String(row.subtitle) : null,
        kind: row.kind === 'video' ? 'video' : 'post',
        mediaUrl: row.mediaUrl != null ? String(row.mediaUrl) : null,
        circleSlug: String(row.circleSlug ?? 'general'),
        createdAt: Number(row.createdAt ?? 0),
        score: Number(row.score ?? 0),
      };
    }),
    recommendedCircles: circlesRows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        circleId: String(row.circleId ?? ''),
        slug: String(row.slug ?? ''),
        title: String(row.title ?? ''),
        chatId: String(row.chatId ?? ''),
        memberCount: Number(row.memberCount ?? 0),
        lastActivityAt: Number(row.lastActivityAt ?? 0),
        isMember: Boolean(row.isMember),
        iconUrl: row.iconUrl != null ? String(row.iconUrl) : null,
        bannerUrl: row.bannerUrl != null ? String(row.bannerUrl) : null,
        rulesText: row.rulesText != null ? String(row.rulesText) : null,
      };
    }),
    notifications: notificationRows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id ?? ''),
        kind: String(row.kind ?? 'generic'),
        title: String(row.title ?? ''),
        body: row.body != null ? String(row.body) : null,
        isRead: Boolean(row.isRead),
        createdAt: Number(row.createdAt ?? 0),
      };
    }),
  };
}

export async function createFeedPostApi(
  userId: string,
  body: {
    title: string;
    subtitle?: string;
    kind?: 'post' | 'video';
    circleSlug?: string;
    mediaUrl?: string;
  }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/feed/posts`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = (await readJsonObjectSafe(res, 'create_post')) as { error?: string };
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(data.error, `create post HTTP ${res.status}`));
}

export async function createModerationReportApi(
  userId: string,
  body: {
    targetType: 'user' | 'message' | 'post';
    targetId: string;
    reason: string;
    details?: string;
  }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/moderation/reports`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = (await readJsonObjectSafe(res, 'moderation_report')) as { error?: string };
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(data.error, `report HTTP ${res.status}`));
}
