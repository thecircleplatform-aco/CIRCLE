import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './voiceSend';

export type DropFeedMode = 'for_you' | 'following' | 'latest';

export type DropPost = {
  id: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  circleId: string | null;
  circleSlug: string;
  circleTitle: string;
  visibility: 'circle' | 'public';
  text: string;
  originalText: string;
  imageUrl: string | null;
  videoUrl: string | null;
  languageCode: string;
  createdAt: number;
  likeCount: number;
  replyCount: number;
  redropCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  authorFollowedByMe: boolean;
  topic: string;
};

export type DropReply = {
  id: string;
  userId: string;
  body: string;
  createdAt: number;
  authorName: string;
  authorAvatarUrl: string | null;
};

export type SuggestedCircle = {
  circleId: string;
  slug: string;
  title: string;
  memberCount: number;
  isMember: boolean;
};

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

export async function fetchDropsFeed(
  userId: string,
  opts?: { mode?: DropFeedMode; topic?: string; cursor?: string | null; limit?: number }
): Promise<{ items: DropPost[]; nextCursor: string | null }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.mode) params.set('mode', opts.mode);
  if (opts?.topic) params.set('topic', opts.topic);
  if (opts?.cursor) params.set('cursor', opts.cursor);
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/drops/feed${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(String(data.error || `drops_feed HTTP ${res.status}`));
  const rows = Array.isArray(data.items) ? data.items : [];
  return {
    items: rows.map((row) => {
      const r = asObj(row);
      return {
        id: String(r.id ?? ''),
        authorUserId: String(r.authorUserId ?? ''),
        authorName: String(r.authorName ?? 'Circle user'),
        authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
        circleId: r.circleId != null ? String(r.circleId) : null,
        circleSlug: String(r.circleSlug ?? 'public'),
        circleTitle: String(r.circleTitle ?? 'Public Profile'),
        visibility: r.visibility === 'public' ? 'public' : 'circle',
        text: String(r.text ?? ''),
        originalText: String(r.originalText ?? r.text ?? ''),
        imageUrl: r.imageUrl != null ? String(r.imageUrl) : null,
        videoUrl: r.videoUrl != null ? String(r.videoUrl) : null,
        languageCode: String(r.languageCode ?? 'en'),
        createdAt: Number(r.createdAt ?? 0),
        likeCount: Number(r.likeCount ?? 0),
        replyCount: Number(r.replyCount ?? 0),
        redropCount: Number(r.redropCount ?? 0),
        likedByMe: Boolean(r.likedByMe),
        savedByMe: Boolean(r.savedByMe),
        authorFollowedByMe: Boolean(r.authorFollowedByMe),
        topic: String(r.topic ?? 'general'),
      } satisfies DropPost;
    }),
    nextCursor: data.nextCursor ? String(data.nextCursor) : null,
  };
}

export async function createDropApi(
  userId: string,
  body: {
    text?: string;
    imageUrl?: string | null;
    videoUrl?: string | null;
    circleId?: string | null;
    visibility?: 'circle' | 'public';
    languageCode?: string;
  }
): Promise<{ postId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/drops`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(String(data.error || `drops_create HTTP ${res.status}`));
  return { postId: String(data.postId ?? '') };
}

async function postSimple(userId: string, path: string, body?: Record<string, unknown>) {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}${path}`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body || {}),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(String(data.error || `drops_action HTTP ${res.status}`));
  return data;
}

export async function toggleDropLikeApi(userId: string, postId: string): Promise<boolean> {
  const out = await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/like`);
  return Boolean(out.liked);
}

export async function toggleDropSaveApi(userId: string, postId: string): Promise<boolean> {
  const out = await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/save`);
  return Boolean(out.saved);
}

export async function redropApi(userId: string, postId: string): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/redrop`);
}

export async function replyDropApi(userId: string, postId: string, body: string): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/reply`, { body });
}

export async function fetchDropReplies(userId: string, postId: string, limit = 80): Promise<DropReply[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/drops/${encodeURIComponent(postId)}/replies?limit=${encodeURIComponent(String(limit))}`,
    { headers: sessionHeaders(userId) }
  );
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(String(data.error || `drops_replies HTTP ${res.status}`));
  const rows = Array.isArray(data.items) ? data.items : [];
  return rows.map((row) => {
    const r = asObj(row);
    return {
      id: String(r.id ?? ''),
      userId: String(r.userId ?? ''),
      body: String(r.body ?? ''),
      createdAt: Number(r.createdAt ?? 0),
      authorName: String(r.authorName ?? 'Circle user'),
      authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
    } satisfies DropReply;
  });
}

export async function toggleDropFollowApi(userId: string, targetUserId: string): Promise<boolean> {
  const out = await postSimple(userId, `/api/drops/follows/${encodeURIComponent(targetUserId)}`);
  return Boolean(out.following);
}

export async function joinCircleFromDropApi(
  userId: string,
  postId: string,
  circleId: string
): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/join-circle`, { circleId });
}

export async function fetchSuggestedCirclesApi(
  userId: string,
  limit = 4
): Promise<SuggestedCircle[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/drops/suggestions/circles?limit=${encodeURIComponent(String(limit))}`, {
    headers: sessionHeaders(userId),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(String(data.error || `drops_suggestions HTTP ${res.status}`));
  const rows = Array.isArray(data.items) ? data.items : [];
  return rows.map((row) => {
    const r = asObj(row);
    return {
      circleId: String(r.circleId ?? ''),
      slug: String(r.slug ?? ''),
      title: String(r.title ?? 'Circle'),
      memberCount: Number(r.memberCount ?? 0),
      isMember: Boolean(r.isMember),
    } satisfies SuggestedCircle;
  });
}
