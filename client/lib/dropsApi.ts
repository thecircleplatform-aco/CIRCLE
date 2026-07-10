import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import type {
  DropAudienceAiMeta,
  DropAudienceFilters,
  DropAudienceMode,
  DropAudiencePool,
  DropAudiencePreview,
} from './dropAudienceTypes';

export type DropFeedMode = 'for_you' | 'circling' | 'following' | 'latest' | 'trending';

export type DropPostType = 'text' | 'image' | 'carousel' | 'question' | 'poll' | 'link' | 'video';

export type DropPostPayload = Record<string, unknown>;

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
  authorCircledByMe: boolean;
  topic: string;
  postType: DropPostType;
  payload: DropPostPayload;
  detectedTopics: string[];
  reachState: string;
  viewCount: number;
  aiRiskScore: number;
  videoDurationMs: number | null;
  authorTotalViews: number;
  authorTotalLikes: number;
  authorCirclesGained: number;
  authorWeeklyGrowth: number;
};

export type DropReply = {
  id: string;
  userId: string;
  body: string;
  imageUrl: string | null;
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

/** Profile grid: image, video, or carousel — not text-only drops. */
export function isDropMediaPost(item: DropPost): boolean {
  if (item.videoUrl?.trim()) return true;
  if (item.imageUrl?.trim()) return true;
  if (item.postType === 'image' || item.postType === 'video') return true;
  if (item.postType === 'carousel') {
    const images = item.payload?.images;
    if (Array.isArray(images) && images.length > 0) return true;
  }
  return false;
}

export function mapDropPost(r: Record<string, unknown>): DropPost {
  const payloadRaw = r.payload;
  const payload =
    payloadRaw && typeof payloadRaw === 'object' && !Array.isArray(payloadRaw)
      ? (payloadRaw as DropPostPayload)
      : {};
  const topicsRaw = r.detectedTopics;
  const detectedTopics = Array.isArray(topicsRaw) ? topicsRaw.map((t) => String(t)) : [];
  const circled = Boolean(r.authorCircledByMe ?? r.authorFollowedByMe);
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
    authorFollowedByMe: circled,
    authorCircledByMe: circled,
    topic: String(r.topic ?? 'general'),
    postType: (String(r.postType ?? 'text') as DropPostType) || 'text',
    payload,
    detectedTopics,
    reachState: String(r.reachState ?? 'normal'),
    viewCount: Number(r.viewCount ?? 0),
    aiRiskScore: Number(r.aiRiskScore ?? 0),
    videoDurationMs: r.videoDurationMs != null ? Number(r.videoDurationMs) : null,
    authorTotalViews: Number(r.authorTotalViews ?? 0),
    authorTotalLikes: Number(r.authorTotalLikes ?? 0),
    authorCirclesGained: Number(r.authorCirclesGained ?? 0),
    authorWeeklyGrowth: Number(r.authorWeeklyGrowth ?? 0),
  };
}

export async function fetchDropsFeed(
  userId: string,
  opts?: { mode?: DropFeedMode; topic?: string; cursor?: string | null; limit?: number; circleId?: string | null }
): Promise<{ items: DropPost[]; nextCursor: string | null }> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.mode) params.set('mode', opts.mode);
  if (opts?.topic) params.set('topic', opts.topic);
  if (opts?.cursor) params.set('cursor', opts.cursor);
  if (opts?.limit) params.set('limit', String(opts.limit));
  const circle = typeof opts?.circleId === 'string' ? opts.circleId.trim() : '';
  if (circle) params.set('circleId', circle);
  const qs = params.toString();
  const res = await fetch(`${api}/api/drops/feed${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_feed HTTP ${res.status}`)
    );
  const rows = Array.isArray(data.items) ? data.items : [];
  return {
    items: rows.map((row) => mapDropPost(asObj(row))),
    nextCursor: data.nextCursor ? String(data.nextCursor) : null,
  };
}

export type CreateDropBody = {
  text?: string;
  imageUrl?: string | null;
  imageUrls?: string[];
  videoUrl?: string | null;
  videoDurationMs?: number | null;
  circleId?: string | null;
  visibility?: 'circle' | 'public';
  languageCode?: string;
  postType?: DropPostType;
  payload?: DropPostPayload;
  audienceMode?: DropAudienceMode;
  audiencePool?: DropAudiencePool;
  audienceFilters?: DropAudienceFilters;
  audienceAi?: DropAudienceAiMeta;
  composerTags?: string[];
};

export type DropAudiencePreviewBody = {
  circleId: string | null;
  audienceMode?: DropAudienceMode;
  audiencePool?: DropAudiencePool;
  audienceFilters?: DropAudienceFilters;
  caption?: string;
  composerTags?: string[];
};

export type DropAudienceSuggestBody = {
  circleId: string | null;
  caption?: string;
  composerTags?: string[];
};

export type DropAudienceSuggestResult = {
  suggestedMode: DropAudienceMode;
  audienceFilters: DropAudienceFilters;
  rationale: string;
  aiSuggested: boolean;
  preview: DropAudiencePreview;
};

function isNetworkLikeError(message: string): boolean {
  return /failed to fetch|network request failed|load failed|networkerror/i.test(message);
}

async function postWithLocalFallback(userId: string, path: string, body: unknown): Promise<Response> {
  const primary = circleApiBaseUrl();
  const candidates = [primary, ...localCircleApiFallbackCandidates(primary)];
  let lastError: unknown = null;
  for (const base of candidates) {
    try {
      return await fetch(`${base}${path}`, {
        method: 'POST',
        headers: sessionHeaders(userId),
        body: JSON.stringify(body),
      });
    } catch (e) {
      lastError = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (!isNetworkLikeError(msg)) throw e;
    }
  }
  if (lastError instanceof Error) throw lastError;
  throw new Error('network_unreachable');
}

export async function previewDropAudienceApi(
  userId: string,
  body: DropAudiencePreviewBody
): Promise<DropAudiencePreview> {
  const res = await postWithLocalFallback(userId, '/api/drops/audience/preview', body);
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `audience_preview HTTP ${res.status}`)
    );
  }
  return {
    eligibleCount: Number(data.eligibleCount ?? 0),
    totalPool: Number(data.totalPool ?? 0),
    sampleUsers: Array.isArray(data.sampleUsers)
      ? data.sampleUsers.map((u) => {
          const row = asObj(u);
          return {
            userId: String(row.userId ?? ''),
            displayName: String(row.displayName ?? 'Circle user'),
            avatarUrl: row.avatarUrl != null ? String(row.avatarUrl) : null,
            country: row.country != null ? String(row.country) : null,
            gender: row.gender != null ? String(row.gender) : null,
            age: row.age != null ? Number(row.age) : null,
            score: Number(row.score ?? 0),
            matchReasons: Array.isArray(row.matchReasons) ? row.matchReasons.map((r) => String(r)) : [],
          };
        })
      : [],
    topMatchReason: data.topMatchReason != null ? String(data.topMatchReason) : null,
    mode: (data.mode === 'restrict' || data.mode === 'promote' ? data.mode : 'everyone') as DropAudienceMode,
    pool: (data.pool === 'followers' || data.pool === 'platform' ? data.pool : 'circle_members') as DropAudiencePool,
  };
}

export async function suggestDropAudienceApi(
  userId: string,
  body: DropAudienceSuggestBody
): Promise<DropAudienceSuggestResult> {
  const res = await postWithLocalFallback(userId, '/api/drops/audience/suggest', body);
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `audience_suggest HTTP ${res.status}`)
    );
  }
  const previewRaw = asObj(data.preview);
  const preview: DropAudiencePreview = {
    eligibleCount: Number(previewRaw.eligibleCount ?? 0),
    totalPool: Number(previewRaw.totalPool ?? 0),
    sampleUsers: Array.isArray(previewRaw.sampleUsers)
      ? previewRaw.sampleUsers.map((u) => {
          const row = asObj(u);
          return {
            userId: String(row.userId ?? ''),
            displayName: String(row.displayName ?? 'Circle user'),
            avatarUrl: row.avatarUrl != null ? String(row.avatarUrl) : null,
            country: row.country != null ? String(row.country) : null,
            gender: row.gender != null ? String(row.gender) : null,
            age: row.age != null ? Number(row.age) : null,
            score: Number(row.score ?? 0),
            matchReasons: Array.isArray(row.matchReasons) ? row.matchReasons.map((r) => String(r)) : [],
          };
        })
      : [],
    topMatchReason: previewRaw.topMatchReason != null ? String(previewRaw.topMatchReason) : null,
    mode: (previewRaw.mode === 'restrict' || previewRaw.mode === 'promote' ? previewRaw.mode : 'everyone') as DropAudienceMode,
    pool: (previewRaw.pool === 'followers' || previewRaw.pool === 'platform'
      ? previewRaw.pool
      : 'circle_members') as DropAudiencePool,
  };
  return {
    suggestedMode: (data.suggestedMode === 'restrict' || data.suggestedMode === 'promote'
      ? data.suggestedMode
      : 'promote') as DropAudienceMode,
    audienceFilters: asObj(data.audienceFilters) as DropAudienceFilters,
    rationale: String(data.rationale ?? ''),
    aiSuggested: Boolean(data.aiSuggested),
    preview,
  };
}

export type DropAudiencePreset = {
  id: string;
  label: string;
  payload: {
    mode?: DropAudienceMode;
    pool?: DropAudiencePool;
    filters?: DropAudienceFilters;
  };
};

export async function listDropAudiencePresetsApi(userId: string): Promise<DropAudiencePreset[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/drops/audience/presets`, { headers: sessionHeaders(userId) });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `presets HTTP ${res.status}`));
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((row) => {
    const r = asObj(row);
    return {
      id: String(r.id ?? ''),
      label: String(r.label ?? 'Preset'),
      payload: asObj(r.payload) as DropAudiencePreset['payload'],
    };
  });
}

export async function saveDropAudiencePresetApi(
  userId: string,
  body: { id?: string; label: string; payload: DropAudiencePreset['payload'] }
): Promise<{ id: string; label: string }> {
  const res = await postWithLocalFallback(userId, '/api/drops/audience/presets', body);
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `presets_save HTTP ${res.status}`));
  return { id: String(data.id ?? ''), label: String(data.label ?? body.label) };
}

export async function createDropApi(userId: string, body: CreateDropBody): Promise<{ postId: string }> {
  const res = await postWithLocalFallback(userId, '/api/drops', body);
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_create HTTP ${res.status}`)
    );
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
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_action HTTP ${res.status}`)
    );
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

export async function editDropApi(userId: string, postId: string, text: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/drops/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ text }),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_edit HTTP ${res.status}`)
    );
}

export async function deleteDropApi(userId: string, postId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/drops/${encodeURIComponent(postId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(userId),
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_delete HTTP ${res.status}`)
    );
}

export async function replyDropApi(
  userId: string,
  postId: string,
  body: string,
  imageUrl?: string | null
): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/reply`, { body, imageUrl: imageUrl || null });
}

export async function reportDropApi(
  userId: string,
  postId: string,
  reasonCode: string,
  details?: string
): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/report`, {
    reasonCode,
    details: details || '',
  });
}

export async function voteDropPollApi(userId: string, postId: string, optionId: string): Promise<void> {
  await postSimple(userId, `/api/drops/${encodeURIComponent(postId)}/poll-vote`, { optionId });
}

export async function fetchDropReplies(userId: string, postId: string, limit = 80): Promise<DropReply[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/drops/${encodeURIComponent(postId)}/replies?limit=${encodeURIComponent(String(limit))}`,
    { headers: sessionHeaders(userId) }
  );
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `drops_replies HTTP ${res.status}`)
    );
  const rows = Array.isArray(data.items) ? data.items : [];
  return rows.map((row) => {
    const r = asObj(row);
    return {
      id: String(r.id ?? ''),
      userId: String(r.userId ?? ''),
      body: String(r.body ?? ''),
      imageUrl: r.imageUrl != null ? String(r.imageUrl) : null,
      createdAt: Number(r.createdAt ?? 0),
      authorName: String(r.authorName ?? 'Circle user'),
      authorAvatarUrl: r.authorAvatarUrl != null ? String(r.authorAvatarUrl) : null,
    } satisfies DropReply;
  });
}

/** Toggle: if already circled, uncircles; otherwise circles. Prefer setCircleCreatorApi for explicit state. */
export async function toggleDropFollowApi(userId: string, targetUserId: string): Promise<boolean> {
  const out = await postSimple(userId, `/api/drops/follows/${encodeURIComponent(targetUserId)}`);
  return Boolean(out.following ?? out.circled);
}

export async function setCircleCreatorApi(userId: string, targetUserId: string, circled: boolean): Promise<boolean> {
  const api = circleApiBaseUrl();
  const path = `/api/users/${encodeURIComponent(targetUserId)}/circle`;
  const res = await fetch(`${api}${path}`, {
    method: circled ? 'POST' : 'DELETE',
    headers: sessionHeaders(userId),
    body: circled ? JSON.stringify({}) : undefined,
  });
  const data = asObj(await res.json().catch(() => ({})));
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `circle HTTP ${res.status}`)
    );
  return Boolean(data.circled ?? data.following ?? circled);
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
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `drops_suggestions HTTP ${res.status}`
      )
    );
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
