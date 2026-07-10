import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';

import { apiErrorOrHttpFallback } from './apiUserFacingError';

import { readJsonObjectSafe } from './httpJson';

import { sessionHeaders, withChatApiAuthRetry } from './circleSession';
import { notifyMartInstallChanged } from '../hooks/useNavigationStore';



export type CircleCatalogKind =

  | 'save_messages'

  | 'pinned_messages'

  | 'rivenn_ai'

  | 'ghost_security'

  | 'ai_support'

  | 'translator'

  | 'web_console'

  | 'family'

  | 'class_study'

  | 'circle_notes'

  | 'smart_reminders'

  | 'circle_studio'

  | 'circle_manager'

  | 'circle_broadcast'

  | 'video_rooms'

  | 'creator_store';



/** v1 Mart ships Save Messages circle only. */

export const V1_MINI_CIRCLE_KIND: CircleCatalogKind = 'save_messages';



export type CircleCatalogItem = {

  id: string;

  slug: string;

  title: string;

  description: string;

  iconUrl: string | null;

  bannerUrl: string | null;

  kind: CircleCatalogKind;

  status: string;

  sortOrder: number;

  installed?: boolean;

  publisherUserId?: string | null;

  publisherDisplayName?: string;

  publisherAvatarUrl?: string | null;

  verificationVariant?: 'company' | 'verified_person' | 'verified_circle' | 'vvip' | 'pro';

  installCount?: number;

  reviewCount?: number;

  avgRating?: number | null;

  commentCount?: number;

  updatedAt?: number;

};



export type CatalogReview = {

  id: string;

  catalogItemId: string;

  userId: string;

  author: string;

  rating: number;

  body: string;

  createdAt: number;

  updatedAt: number;

};



export type CatalogComment = {

  id: string;

  catalogItemId: string;

  userId: string;

  author: string;

  body: string;

  createdAt: number;

};



export type CatalogItemContext = {

  item: CircleCatalogItem;

  reviews: CatalogReview[];

  comments: CatalogComment[];

  myReview: CatalogReview | null;

};



export type CircleInstall = {

  id: string;

  userId: string;

  catalogItemId: string;

  kind: CircleCatalogKind;

  privateCircleId: string | null;

  title: string;

  config: Record<string, unknown>;

  installedAt: number;

  catalogTitle?: string;

  catalogSlug?: string;

};



export type SavedMessageRef = {

  id: string;

  installId: string;

  userId: string;

  sourceChatId: string;

  sourceMessageId: string;

  sourceMode: string;

  sourceTargetId: string;

  sourceChatTitle: string;

  snippet: string;

  senderLabel: string;

  savedAt: number;

};



export type SavedMessageRefItem = SavedMessageRef & { kind: 'ref' };



export type SavedMessageNoteItem = {

  kind: 'note';

  id: string;

  installId: string;

  userId: string;

  body: string;

  createdAt: number;

};



export type SavedFeedItem = SavedMessageRefItem | SavedMessageNoteItem;



export type PinnedMessageRef = {

  id: string;

  userId: string;

  chatId: string;

  messageId: string;

  sourceMode: string;

  sourceTargetId: string;

  sourceChatTitle: string;

  snippet: string;

  senderLabel: string;

  pinnedAt: number;

};



function martHeaders(userId: string): HeadersInit {

  return sessionHeaders(userId);

}



function martApiError(data: Record<string, unknown>, status: number, context: string): Error {

  const message = typeof data.message === 'string' ? data.message : '';

  if (message.includes('No handler for this API path')) {

    return new Error('mart_api_missing');

  }

  const code = typeof data.error === 'string' ? data.error : undefined;

  return new Error(apiErrorOrHttpFallback(code, `${context} HTTP ${status}`));

}



async function martFetch<T>(

  userId: string,

  path: string,

  init?: RequestInit,

  context = 'mart'

): Promise<T> {

  const bases = [circleApiBaseUrl(), ...localCircleApiFallbackCandidates(circleApiBaseUrl())];

  const seen = new Set<string>();

  let lastErr: unknown = null;



  for (const base of bases) {

    const normalized = base.replace(/\/+$/, '');

    if (seen.has(normalized)) continue;

    seen.add(normalized);

    try {

      const res = await fetch(`${normalized}${path}`, {

        ...init,

        headers: { ...martHeaders(userId), ...(init?.headers || {}) },

      });

      const data = await readJsonObjectSafe(res, context);

      if (!res.ok) {

        throw martApiError(data, res.status, context);

      }

      return data as T;

    } catch (e) {

      lastErr = e;

    }

  }



  if (lastErr instanceof Error) throw lastErr;

  throw new Error('mart_request_failed');

}



export async function fetchCircleCatalogApi(userId: string): Promise<CircleCatalogItem[]> {

  const data = await martFetch<{ items?: CircleCatalogItem[] }>(

    userId,

    '/api/mart/circle-catalog',

    undefined,

    'mart_catalog'

  );

  return Array.isArray(data.items) ? data.items : [];

}



export async function fetchTrendingCircleCatalogApi(

  userId: string,

  limit = 12

): Promise<CircleCatalogItem[]> {

  const data = await martFetch<{ items?: CircleCatalogItem[] }>(

    userId,

    `/api/mart/circle-catalog/trending?limit=${encodeURIComponent(String(limit))}`,

    undefined,

    'mart_catalog_trending'

  );

  return Array.isArray(data.items) ? data.items : [];

}



export async function fetchCatalogItemContextApi(

  userId: string,

  catalogId: string

): Promise<CatalogItemContext> {

  const data = await martFetch<CatalogItemContext & { ok?: boolean }>(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/context`,

    undefined,

    'mart_catalog_context'

  );

  if (!data.item) {

    throw new Error('mart_catalog_context_bad_response');

  }

  return {

    item: data.item,

    reviews: Array.isArray(data.reviews) ? data.reviews : [],

    comments: Array.isArray(data.comments) ? data.comments : [],

    myReview: data.myReview ?? null,

  };

}



export async function postCatalogReviewApi(

  userId: string,

  catalogId: string,

  payload: { rating: number; body?: string }

): Promise<CatalogReview> {

  const data = await martFetch<{ review?: CatalogReview }>(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/reviews`,

    {

      method: 'POST',

      body: JSON.stringify(payload),

    },

    'mart_catalog_review_post'

  );

  if (!data.review) {

    throw new Error('mart_catalog_review_bad_response');

  }

  return data.review;

}



export async function postCatalogCommentApi(

  userId: string,

  catalogId: string,

  body: string

): Promise<CatalogComment> {

  const data = await martFetch<{ comment?: CatalogComment }>(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/comments`,

    {

      method: 'POST',

      body: JSON.stringify({ body }),

    },

    'mart_catalog_comment_post'

  );

  if (!data.comment) {

    throw new Error('mart_catalog_comment_bad_response');

  }

  return data.comment;

}



export async function fetchMyCircleInstallsApi(userId: string): Promise<CircleInstall[]> {

  const data = await martFetch<{ installs?: CircleInstall[] }>(

    userId,

    '/api/mart/circle-installs/mine',

    undefined,

    'mart_installs'

  );

  return Array.isArray(data.installs) ? data.installs : [];

}



export async function installCircleCatalogApi(

  userId: string,

  catalogId: string,

  config?: Record<string, unknown>

): Promise<{ install: CircleInstall; created: boolean }> {

  const data = await martFetch<{ install?: CircleInstall; created?: boolean }>(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/install`,

    {

      method: 'POST',

      body: JSON.stringify({ config: config || {} }),

    },

    'mart_install'

  );

  if (!data.install) {

    throw new Error('mart_install_bad_response');

  }

  notifyMartInstallChanged();

  return { install: data.install, created: Boolean(data.created) };

}

export async function uninstallCircleCatalogApi(

  userId: string,

  catalogId: string

): Promise<void> {

  await martFetch(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/install`,

    { method: 'DELETE' },

    'mart_uninstall'

  );

  notifyMartInstallChanged();

}



export async function updateCircleCatalogInstallApi(

  userId: string,

  catalogId: string

): Promise<CircleInstall> {

  const data = await martFetch<{ install?: CircleInstall }>(

    userId,

    `/api/mart/circle-catalog/${encodeURIComponent(catalogId)}/update`,

    { method: 'POST', body: JSON.stringify({}) },

    'mart_update_install'

  );

  if (!data.install) {

    throw new Error('mart_update_bad_response');

  }

  notifyMartInstallChanged();

  return data.install;

}



export async function resolveCatalogItemId(

  userId: string,

  catalogId: string,

  kind: CircleCatalogKind

): Promise<string | null> {

  if (!catalogId.startsWith('local-')) return catalogId;

  const fresh = await fetchCircleCatalogApi(userId).catch(() => []);

  return fresh.find((i) => i.kind === kind)?.id ?? null;

}



/** @deprecated Use resolveCatalogItemId */
export async function resolveSaveMessagesCatalogId(

  userId: string,

  catalogId: string

): Promise<string | null> {

  if (catalogId !== 'local-save-messages') return catalogId;

  return resolveCatalogItemId(userId, catalogId, V1_MINI_CIRCLE_KIND);

}



/** Ensure Saved Messages mini-circle is installed (checks installs API, not catalog flag). */

export async function ensureSaveMessagesInstalled(userId: string): Promise<void> {

  const installs = await fetchMyCircleInstallsApi(userId).catch(() => []);

  if (installs.some((i) => i.kind === V1_MINI_CIRCLE_KIND)) return;

  const catalog = await fetchCircleCatalogApi(userId);

  const item = catalog.find((c) => c.kind === V1_MINI_CIRCLE_KIND);

  if (!item) {

    throw new Error('mart_save_messages_unavailable');

  }

  const catalogId = await resolveSaveMessagesCatalogId(userId, item.id);

  if (!catalogId) {

    throw new Error('mart_save_messages_unavailable');

  }

  await installCircleCatalogApi(userId, catalogId);

}



/** Install + auth retry — use before save from chat toolbox. */

export async function ensureSaveMessagesInstalledWithRetry(userId: string): Promise<void> {

  await withChatApiAuthRetry(() => ensureSaveMessagesInstalled(userId));

}

export const CIRCLE_STUDIO_KIND: CircleCatalogKind = 'circle_studio';

/** Ensure Circle Studio mini-circle is installed. */
export async function ensureCircleStudioInstalled(userId: string): Promise<void> {
  const installs = await fetchMyCircleInstallsApi(userId).catch(() => []);
  if (installs.some((i) => i.kind === CIRCLE_STUDIO_KIND)) return;

  const catalog = await fetchCircleCatalogApi(userId);
  const item = catalog.find((c) => c.kind === CIRCLE_STUDIO_KIND);
  if (!item?.id) {
    throw new Error('mart_circle_studio_unavailable');
  }
  await installCircleCatalogApi(userId, item.id);
}

export async function ensureCircleStudioInstalledWithRetry(userId: string): Promise<void> {
  await withChatApiAuthRetry(() => ensureCircleStudioInstalled(userId));
}



export async function fetchSavedMessagesApi(userId: string): Promise<SavedFeedItem[]> {

  const data = await martFetch<{ items?: SavedFeedItem[] }>(

    userId,

    '/api/mart/saved-messages',

    undefined,

    'mart_saved_messages'

  );

  return Array.isArray(data.items) ? data.items : [];

}



export async function postSavedMessageNoteApi(

  userId: string,

  body: string

): Promise<SavedMessageNoteItem> {

  const data = await martFetch<{ item?: SavedMessageNoteItem }>(

    userId,

    '/api/mart/saved-messages/notes',

    {

      method: 'POST',

      body: JSON.stringify({ body }),

    },

    'mart_saved_note_post'

  );

  if (!data.item) {

    throw new Error('mart_note_bad_response');

  }

  return data.item;

}



export async function saveMessageToCircleApi(

  userId: string,

  payload: {

    sourceChatId: string;

    sourceMessageId: string;

    sourceMode: string;

    sourceTargetId: string;

    sourceChatTitle: string;

    snippet: string;

    senderLabel: string;

  }

): Promise<SavedMessageRef> {

  const data = await martFetch<{ item?: SavedMessageRef }>(userId, '/api/mart/saved-messages', {

    method: 'POST',

    body: JSON.stringify(payload),

  }, 'mart_saved_messages_post');

  if (!data.item) {

    throw new Error('mart_save_bad_response');

  }

  return data.item;

}



export async function fetchPinnedMessagesApi(userId: string): Promise<PinnedMessageRef[]> {

  const data = await martFetch<{ items?: PinnedMessageRef[] }>(

    userId,

    '/api/mart/pinned-messages',

    undefined,

    'mart_pinned_messages'

  );

  return Array.isArray(data.items) ? data.items : [];

}



export async function pinMessageApi(

  userId: string,

  payload: {

    chatId: string;

    messageId: string;

    sourceMode: string;

    sourceTargetId: string;

    sourceChatTitle: string;

    snippet: string;

    senderLabel: string;

  }

): Promise<PinnedMessageRef> {

  const data = await martFetch<{ item?: PinnedMessageRef }>(userId, '/api/mart/pinned-messages', {

    method: 'POST',

    body: JSON.stringify(payload),

  }, 'mart_pinned_messages_post');

  if (!data.item) {

    throw new Error('mart_pin_bad_response');

  }

  return data.item;

}



export async function unpinMessageApi(

  userId: string,

  chatId: string,

  messageId: string

): Promise<void> {

  await martFetch(userId, '/api/mart/pinned-messages', {

    method: 'DELETE',

    body: JSON.stringify({ chatId, messageId }),

  }, 'mart_pinned_messages_delete');

}



export async function checkMessagePinnedApi(

  userId: string,

  chatId: string,

  messageId: string

): Promise<boolean> {

  const data = await martFetch<{ pinned?: boolean }>(

    userId,

    `/api/mart/pinned-messages/check?chatId=${encodeURIComponent(chatId)}&messageId=${encodeURIComponent(messageId)}`,

    undefined,

    'mart_pinned_check'

  );

  return Boolean(data.pinned);

}


