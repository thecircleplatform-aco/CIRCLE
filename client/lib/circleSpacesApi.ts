import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { withCircleApiLocalFallback } from './circleApiFetch';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { fetchWithTimeout, isNetworkFetchError, readJsonObjectSafe } from './httpJson';
import { isHiddenSystemDmPeer } from './officialBroadcast';
import type { ServerMessage } from './circleMessagesApi';

export type CircleDossierPerson = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
};

export type CircleDossierAdmin = CircleDossierPerson & {
  badgeLabel: string;
  since: number;
};

export type CircleGrowthMetrics = {
  label: string;
  members7d: number;
  members30d: number;
  pct30d: number;
};

export type CircleCertificateLetterBody = {
  headline: string;
  summary: string;
  paragraphs: string[];
  tags: string[];
  aiGenerated?: boolean;
};

export type CircleCertificateInfo = {
  id: string;
  status: 'pending' | 'approved' | 'revoked';
  licenseNumber: string | null;
  issuedBy: string;
  issuerMotherNetwork: string;
  issuerPlatform: string;
  platformLiabilityPct: number;
  adminLiabilityPct: number;
  approvedAt: number | null;
  signedByFounder: string;
  signedByCofounder: string;
  signatureHash: string | null;
  letterPreview: string;
  letterBody?: CircleCertificateLetterBody | null;
  reviewNotes: string | null;
};

export type CircleContext = {
  circleId: string;
  slug: string;
  chatId: string;
  title: string;
  memberCount: number;
  isMember: boolean;
  iconUrl: string | null;
  bannerUrl: string | null;
  rulesText: string | null;
  owner?: CircleDossierPerson | null;
  admins?: CircleDossierAdmin[];
  foundedAt?: number;
  ageRestriction?: string;
  securityLevel?: string;
  growth?: CircleGrowthMetrics;
  certificate?: CircleCertificateInfo | null;
  registryUpdatedAt?: number;
  isVerified?: boolean;
  viewerIsAdmin?: boolean;
};

export type CircleReview = {
  id: string;
  userId: string;
  author: string;
  rating: number;
  body: string;
  createdAt: number;
  updatedAt: number;
};

export function isCircleReviewEdited(review: Pick<CircleReview, 'createdAt' | 'updatedAt'>): boolean {
  return Number(review.updatedAt || 0) > Number(review.createdAt || 0) + 999;
}

export type CircleComment = {
  id: string;
  userId: string;
  author: string;
  body: string;
  createdAt: number;
};

function parseCircleCertificateInfo(certRaw: Record<string, unknown> | null | undefined): CircleCertificateInfo | null {
  if (!certRaw) return null;
  const letterRaw = certRaw.letterBody as Record<string, unknown> | null | undefined;
  const letterBody =
    letterRaw && typeof letterRaw === 'object'
      ? {
          headline: String(letterRaw.headline ?? 'Certificate of Authorization'),
          summary: String(letterRaw.summary ?? ''),
          paragraphs: Array.isArray(letterRaw.paragraphs)
            ? letterRaw.paragraphs.map((p) => String(p)).filter(Boolean)
            : [],
          tags: Array.isArray(letterRaw.tags) ? letterRaw.tags.map((t) => String(t)).filter(Boolean) : [],
          aiGenerated: Boolean(letterRaw.aiGenerated),
        }
      : null;
  return {
    id: String(certRaw.id ?? ''),
    status: (certRaw.status as CircleCertificateInfo['status']) || 'pending',
    licenseNumber: certRaw.licenseNumber != null ? String(certRaw.licenseNumber) : null,
    issuedBy: String(certRaw.issuedBy ?? ''),
    issuerMotherNetwork: String(certRaw.issuerMotherNetwork ?? 'ACO'),
    issuerPlatform: String(certRaw.issuerPlatform ?? 'Circle'),
    platformLiabilityPct: Number(certRaw.platformLiabilityPct ?? 0),
    adminLiabilityPct: Number(certRaw.adminLiabilityPct ?? 0),
    approvedAt: certRaw.approvedAt != null ? Number(certRaw.approvedAt) : null,
    signedByFounder: String(certRaw.signedByFounder ?? ''),
    signedByCofounder: String(certRaw.signedByCofounder ?? ''),
    signatureHash: certRaw.signatureHash != null ? String(certRaw.signatureHash) : null,
    letterPreview: String(certRaw.letterPreview ?? ''),
    letterBody,
    reviewNotes: certRaw.reviewNotes != null ? String(certRaw.reviewNotes) : null,
  };
}

export async function fetchCircleContext(
  userId: string,
  circleId: string
): Promise<CircleContext> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/circles/${encodeURIComponent(circleId)}/context`,
    { headers: sessionHeaders(userId) }
  );
  const data = await readJsonObjectSafe(res, 'circle_context');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `context HTTP ${res.status}`)
    );
  }
  const ownerRaw = data.owner as Record<string, unknown> | null | undefined;
  const adminsRaw = Array.isArray(data.admins) ? data.admins : [];
  const growthRaw = data.growth as Record<string, unknown> | undefined;
  const certRaw = data.certificate as Record<string, unknown> | null | undefined;

  return {
    circleId: String(data.circleId ?? ''),
    slug: String(data.slug ?? ''),
    chatId: String(data.chatId ?? ''),
    title: String(data.title ?? 'Circle'),
    memberCount: Number(data.memberCount ?? 0),
    isMember: Boolean(data.isMember),
    iconUrl: data.iconUrl != null ? String(data.iconUrl) : null,
    bannerUrl: data.bannerUrl != null ? String(data.bannerUrl) : null,
    rulesText: data.rulesText != null ? String(data.rulesText) : null,
    owner: ownerRaw
      ? {
          userId: String(ownerRaw.userId ?? ''),
          displayName: String(ownerRaw.displayName ?? 'Owner'),
          avatarUrl: ownerRaw.avatarUrl != null ? String(ownerRaw.avatarUrl) : null,
        }
      : null,
    admins: adminsRaw.map((a) => {
      const row = a as Record<string, unknown>;
      return {
        userId: String(row.userId ?? ''),
        displayName: String(row.displayName ?? 'Admin'),
        avatarUrl: row.avatarUrl != null ? String(row.avatarUrl) : null,
        badgeLabel: String(row.badgeLabel ?? 'Circle Admin'),
        since: Number(row.since ?? 0),
      };
    }),
    foundedAt: data.foundedAt != null ? Number(data.foundedAt) : undefined,
    ageRestriction: data.ageRestriction != null ? String(data.ageRestriction) : undefined,
    securityLevel: data.securityLevel != null ? String(data.securityLevel) : undefined,
    growth: growthRaw
      ? {
          label: String(growthRaw.label ?? 'steady'),
          members7d: Number(growthRaw.members7d ?? 0),
          members30d: Number(growthRaw.members30d ?? 0),
          pct30d: Number(growthRaw.pct30d ?? 0),
        }
      : undefined,
    certificate: parseCircleCertificateInfo(certRaw),
    registryUpdatedAt: data.registryUpdatedAt != null ? Number(data.registryUpdatedAt) : undefined,
    isVerified: Boolean(data.isVerified ?? (certRaw && certRaw.status === 'approved')),
    viewerIsAdmin: Boolean(data.viewerIsAdmin),
  };
}

export async function joinCircleApi(userId: string, circleId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/join`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = (await readJsonObjectSafe(res, 'circle_join')) as { error?: string };
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `join HTTP ${res.status}`));
  }
}

export async function leaveCircleApi(userId: string, circleId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/leave`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = (await readJsonObjectSafe(res, 'circle_leave')) as { error?: string };
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `leave HTTP ${res.status}`));
  }
}

export async function fetchCircleReviewsApi(
  userId: string,
  circleId: string,
  opts?: { limit?: number }
): Promise<CircleReview[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/reviews${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'circle_reviews_list');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `reviews HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.reviews) ? data.reviews : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    const createdAt = Number(r.createdAt ?? 0);
    return {
      id: String(r.id ?? ''),
      userId: String(r.userId ?? ''),
      author: String(r.author ?? 'Circle user'),
      rating: Math.max(1, Math.min(5, Math.floor(Number(r.rating ?? 0)))),
      body: String(r.body ?? ''),
      createdAt,
      updatedAt: Number(r.updatedAt ?? createdAt),
    };
  });
}

export async function submitCircleReviewApi(
  userId: string,
  circleId: string,
  payload: { rating: number; body: string }
): Promise<{ id: string; createdAt: number; updatedAt: number }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/reviews`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({
      rating: Math.max(1, Math.min(5, Math.floor(Number(payload.rating) || 0))),
      body: String(payload.body || '').slice(0, 400),
    }),
  });
  const data = await readJsonObjectSafe(res, 'circle_review_create');
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : undefined;
    if (res.status === 409 || code === 'already_exists') {
      const err = new Error('You already posted a review. Edit or delete yours below.');
      (err as Error & { code?: string }).code = 'ALREADY_EXISTS';
      throw err;
    }
    throw new Error(apiErrorOrHttpFallback(code, `review_create HTTP ${res.status}`));
  }
  const now = Date.now();
  return {
    id: String(data.id ?? ''),
    createdAt: Number(data.createdAt ?? now),
    updatedAt: Number(data.updatedAt ?? now),
  };
}

export async function patchCircleReviewApi(
  userId: string,
  circleId: string,
  reviewId: string,
  payload: { rating: number; body: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/circles/${encodeURIComponent(circleId)}/reviews/${encodeURIComponent(reviewId)}`,
    {
      method: 'PATCH',
      headers: sessionHeaders(userId),
      body: JSON.stringify({
        rating: Math.max(1, Math.min(5, Math.floor(Number(payload.rating) || 0))),
        body: String(payload.body || '').slice(0, 400),
      }),
    }
  );
  const data = await readJsonObjectSafe(res, 'circle_review_patch');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `review_patch HTTP ${res.status}`)
    );
  }
}

export async function deleteCircleReviewApi(
  userId: string,
  circleId: string,
  reviewId: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/circles/${encodeURIComponent(circleId)}/reviews/${encodeURIComponent(reviewId)}`,
    { method: 'DELETE', headers: sessionHeaders(userId) }
  );
  const data = await readJsonObjectSafe(res, 'circle_review_delete');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `review_delete HTTP ${res.status}`)
    );
  }
}

export async function fetchCircleCommentsApi(
  userId: string,
  circleId: string,
  opts?: { limit?: number }
): Promise<CircleComment[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/comments${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'circle_comments_list');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `comments HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.comments) ? data.comments : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      userId: String(r.userId ?? ''),
      author: String(r.author ?? 'Circle user'),
      body: String(r.body ?? ''),
      createdAt: Number(r.createdAt ?? 0),
    };
  });
}

export async function submitCircleCommentApi(
  userId: string,
  circleId: string,
  payload: { body: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/circles/${encodeURIComponent(circleId)}/comments`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(payload),
  });
  const data = await readJsonObjectSafe(res, 'circle_comment_create');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `comment_create HTTP ${res.status}`)
    );
  }
}

export type DmPrefsSummary = {
  effectiveAutoDeleteSec: number;
  effectiveDisableSharing: boolean;
  myAutoDeleteSec: number;
  myDisableSharing: boolean;
  isSecret: boolean;
};

export type OpenDmResult = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  peerAvatarUrl?: string | null;
  peerGender?: string;
  /** Peer’s saved country (display name or ISO2), when present. */
  peerCountry?: string | null;
  isSecret?: boolean;
  dmPrefs?: DmPrefsSummary | null;
  isSupportThread?: boolean;
  supportTargetUserId?: string;
};

export type EnsureAiAssistantResult = {
  chatId: string;
  kind: string;
  targetId: string;
  peerUserId: string;
  peerDisplayName: string;
  title: string;
};

export type EnsureOfficialBroadcastResult = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  title: string;
  peerAvatarUrl?: string | null;
  peerGender?: string;
  lastActivityAt?: number;
  lastMessageText?: string;
  unreadCount?: number;
  isOfficialBroadcast?: boolean;
  readOnly?: boolean;
};

export function officialBroadcastDmFromEnsure(data: EnsureOfficialBroadcastResult): PrivateDmChat {
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? ''),
    peerDisplayName: String(data.peerDisplayName ?? data.title ?? 'Circle Official'),
    peerAvatarUrl: data.peerAvatarUrl != null ? String(data.peerAvatarUrl) : null,
    peerGender: String(data.peerGender ?? 'other'),
    lastActivityAt: Number(data.lastActivityAt ?? Date.now()),
    lastMessageText: String(data.lastMessageText ?? ''),
    unreadCount: Math.max(0, Math.floor(Number(data.unreadCount ?? 0))),
    isOfficialBroadcast: true,
    readOnly: Boolean(data.readOnly ?? true),
  };
}

function sanitizePrivateDmChats(chats: PrivateDmChat[]): PrivateDmChat[] {
  return chats.filter((c) => c.isOfficialBroadcast || !isHiddenSystemDmPeer(c.peerUserId));
}

export function mergeOfficialBroadcastDmList(
  chats: PrivateDmChat[],
  ensured: EnsureOfficialBroadcastResult | null | undefined
): PrivateDmChat[] {
  const visible = sanitizePrivateDmChats(chats);
  if (!ensured?.chatId || !ensured.peerUserId) return visible;
  const row = officialBroadcastDmFromEnsure(ensured);
  const without = visible.filter((c) => c.peerUserId !== row.peerUserId);
  return [row, ...without].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
}

export type OfficialBroadcastComposeAccess = {
  canCompose: boolean;
  isOfficialAccount: boolean;
};

export type OfficialBroadcastSendResult = {
  ok: boolean;
  sent: number;
  totalTargets: number;
  message?: Record<string, unknown>;
};

export type OfficialComposeChatResult = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  title: string;
};

/** Server allows at most this many members per user-created group (includes creator). */
export const USER_GROUP_MEMBER_LIMIT = 32;

export type PrivateDmChat = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  peerAvatarUrl: string | null;
  peerGender?: string;
  /** Peer’s Circle ID when set; use for group invites without re-typing. */
  peerCircleId?: string | null;
  lastActivityAt: number;
  lastMessageText: string;
  /** Messages from others after your read cursor (server); absent on older responses → 0. */
  unreadCount?: number;
  isSupportThread?: boolean;
  supportTargetUserId?: string;
  isOfficialBroadcast?: boolean;
  readOnly?: boolean;
};

export type VoiceRoomParticipantPreview = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  isHost?: boolean;
};

export type LiveVoiceRoom = {
  roomId: string;
  circleId: string;
  slug: string;
  circleTitle: string;
  title: string;
  chatId: string;
  hostUserId: string;
  startedAt: number;
  participantCount: number;
  joinedByMe: boolean;
  /** 'voice' | 'video' — older servers omit this; defaults to 'voice'. */
  kind?: 'voice' | 'video';
  /** Up to 12 members for roster UI (server-ordered by join time). */
  participantPreviews?: VoiceRoomParticipantPreview[];
};

/** Same shape as `LiveVoiceRoom`, kept distinct for callsite clarity. */
export type LiveVideoRoom = LiveVoiceRoom;

export type DiscoverCircle = {
  circleId: string;
  slug: string;
  title: string;
  chatId: string;
  memberCount: number;
  lastActivityAt: number;
  isMember: boolean;
  /** Messages from others after your read cursor (server); absent on older responses → 0. */
  unreadCount?: number;
  iconUrl: string | null;
  bannerUrl: string | null;
  rulesText: string | null;
  isVerified?: boolean;
};

export async function discoverCirclesApi(
  userId: string,
  opts?: { limit?: number; search?: string }
): Promise<DiscoverCircle[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  const qs = params.toString();
  const path = `/api/circles${qs ? `?${qs}` : ''}`;

  const requestAtBase = async (api: string): Promise<DiscoverCircle[]> => {
    const res = await fetchWithTimeout(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'circles_discover');
    if (!res.ok) {
      if (res.status === 404 && String(data.error).trim() === 'not_found') {
        return [];
      }
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `discover HTTP ${res.status}`)
      );
    }
    const rows = Array.isArray(data.circles) ? data.circles : [];
    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        circleId: String(r.circleId ?? ''),
        slug: String(r.slug ?? ''),
        title: String(r.title ?? 'Circle'),
        chatId: String(r.chatId ?? ''),
        memberCount: Number(r.memberCount ?? 0),
        lastActivityAt: Number(r.lastActivityAt ?? 0),
        isMember: Boolean(r.isMember),
        unreadCount: Math.max(0, Math.floor(Number(r.unreadCount ?? r.unread_count ?? 0))),
        iconUrl: r.iconUrl != null ? String(r.iconUrl) : null,
        bannerUrl: r.bannerUrl != null ? String(r.bannerUrl) : null,
        rulesText: r.rulesText != null ? String(r.rulesText) : null,
        isVerified: Boolean(r.isVerified),
      };
    });
  };

  try {
    return await withCircleApiLocalFallback((api) => requestAtBase(api));
  } catch (err) {
    if (__DEV__) console.warn('[discoverCirclesApi]', err);
    throw err;
  }
}

/** Active voice rooms from `voice_rooms` (group calls), not chat message activity. */
export async function fetchActiveVoiceRoomsApi(
  userId: string,
  opts?: { limit?: number }
): Promise<LiveVoiceRoom[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const path = `/api/voice-rooms/active${qs ? `?${qs}` : ''}`;

  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'voice_rooms_active');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_rooms HTTP ${res.status}`)
      );
    }
    const rows = Array.isArray(data.rooms) ? data.rooms : [];
    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        roomId: String(r.roomId ?? ''),
        circleId: String(r.circleId ?? ''),
        slug: String(r.slug ?? ''),
        circleTitle: String(r.circleTitle ?? 'Circle'),
        title: String(r.title ?? 'Voice Room'),
        chatId: String(r.chatId ?? ''),
        hostUserId: String(r.hostUserId ?? ''),
        startedAt: Number(r.startedAt ?? 0),
        participantCount: Number(r.participantCount ?? 0),
        joinedByMe: Boolean(r.joinedByMe),
        kind: r.kind === 'video' ? 'video' : 'voice',
        participantPreviews: Array.isArray(r.participantPreviews)
          ? (r.participantPreviews as Record<string, unknown>[]).map((p) => ({
              userId: String(p.userId ?? ''),
              displayName: String(p.displayName ?? 'Member'),
              avatarUrl: p.avatarUrl != null ? String(p.avatarUrl) : null,
            }))
          : undefined,
      };
    });
  });
}

/** Active **video** rooms (camera + mic), distinct from voice rooms. */
export async function fetchActiveVideoRoomsApi(
  userId: string,
  opts?: { limit?: number }
): Promise<LiveVideoRoom[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/video-rooms/active${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'video_rooms_active');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `video_rooms HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.rooms) ? data.rooms : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      roomId: String(r.roomId ?? ''),
      circleId: String(r.circleId ?? ''),
      slug: String(r.slug ?? ''),
      circleTitle: String(r.circleTitle ?? 'Circle'),
      title: String(r.title ?? 'Video Room'),
      chatId: String(r.chatId ?? ''),
      hostUserId: String(r.hostUserId ?? ''),
      startedAt: Number(r.startedAt ?? 0),
      participantCount: Number(r.participantCount ?? 0),
      joinedByMe: Boolean(r.joinedByMe),
      kind: 'video' as const,
      participantPreviews: Array.isArray(r.participantPreviews)
        ? (r.participantPreviews as Record<string, unknown>[]).map((p) => ({
            userId: String(p.userId ?? ''),
            displayName: String(p.displayName ?? 'Member'),
            avatarUrl: p.avatarUrl != null ? String(p.avatarUrl) : null,
          }))
        : undefined,
    };
  });
}

/** @deprecated Use `fetchActiveVoiceRoomsApi` (same implementation). */
export const fetchLiveVoiceRoomsApi = fetchActiveVoiceRoomsApi;

export type CreateRoomDetailedPayload = {
  title: string;
  description?: string;
  visibility?: 'public' | 'private' | 'circle' | 'event';
  kind?: 'voice' | 'video';
  maxParticipants?: number;
  circleId: string;
  waitingRoom?: boolean;
  lowDataMode?: boolean;
  language?: string;
  scheduledAt?: number | null;
};

export async function createRoomDetailedApi(
  userId: string,
  payload: CreateRoomDetailedPayload
): Promise<LiveVoiceRoom & { inviteToken?: string; maxParticipants?: number }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice/rooms`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(payload),
  });
  const data = await readJsonObjectSafe(res, 'voice_room_create');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_room_create HTTP ${res.status}`)
    );
  }
  const r = (data.room || {}) as Record<string, unknown>;
  const pc = Number(r.participantCount ?? NaN);
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Voice Room'),
    chatId: String(r.chatId ?? ''),
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: Number.isFinite(pc) && pc >= 0 ? pc : 1,
    joinedByMe: true,
    kind: String(r.kind || payload.kind || 'voice') === 'video' ? 'video' : 'voice',
    inviteToken: r.inviteToken != null ? String(r.inviteToken) : undefined,
    maxParticipants: r.maxParticipants != null ? Number(r.maxParticipants) : undefined,
  };
}

export async function fetchVoiceRoomByInviteApi(
  userId: string,
  inviteToken: string
): Promise<{ roomId: string; circleId: string; title: string; kind: 'voice' | 'video' }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice/rooms/invite/${encodeURIComponent(inviteToken)}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'voice_invite');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `invite HTTP ${res.status}`)
    );
  }
  const r = (data.room || {}) as Record<string, unknown>;
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    title: String(r.title ?? 'Room'),
    kind: String(r.kind || 'voice') === 'video' ? 'video' : 'voice',
  };
}

export async function discoverVoiceRoomsApi(
  userId: string,
  opts?: { limit?: number; language?: string; kind?: 'voice' | 'video' }
): Promise<LiveVoiceRoom[]> {
  const api = circleApiBaseUrl();
  const qs = new URLSearchParams();
  if (opts?.limit) qs.set('limit', String(opts.limit));
  if (opts?.language) qs.set('language', opts.language);
  if (opts?.kind) qs.set('kind', opts.kind);
  const res = await fetch(`${api}/api/voice/rooms/discover?${qs}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'voice_discover');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `discover HTTP ${res.status}`)
    );
  }
  const rooms = Array.isArray(data.rooms) ? data.rooms : [];
  return rooms.map((r: Record<string, unknown>) => ({
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Room'),
    chatId: '',
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: Number(r.participantCount ?? 0),
    joinedByMe: false,
    kind: String(r.kind || 'voice') === 'video' ? ('video' as const) : ('voice' as const),
  }));
}

export async function startVoiceRoomApi(
  userId: string,
  circleId: string
): Promise<LiveVoiceRoom> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-rooms/start`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ circleId }),
  });
  const data = await readJsonObjectSafe(res, 'voice_room_start');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_room_start HTTP ${res.status}`)
    );
  }
  const r = (data.room || {}) as Record<string, unknown>;
  const pc = Number(r.participantCount ?? NaN);
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Voice Room'),
    chatId: String(r.chatId ?? ''),
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: Number.isFinite(pc) && pc >= 0 ? pc : 1,
    joinedByMe: true,
  };
}

export async function joinVoiceRoomApi(userId: string, roomId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-rooms/${encodeURIComponent(roomId)}/join`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'voice_room_join');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_room_join HTTP ${res.status}`)
    );
  }
}

export async function leaveVoiceRoomApi(userId: string, roomId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-rooms/${encodeURIComponent(roomId)}/leave`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'voice_room_leave');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_room_leave HTTP ${res.status}`)
    );
  }
}

/** Start (or join existing) a **video** room for the given circle. */
export async function startVideoRoomApi(
  userId: string,
  circleId: string
): Promise<LiveVideoRoom> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/video-rooms/start`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ circleId }),
  });
  const data = await readJsonObjectSafe(res, 'video_room_start');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `video_room_start HTTP ${res.status}`)
    );
  }
  const r = (data.room || {}) as Record<string, unknown>;
  const pcv = Number(r.participantCount ?? NaN);
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Video Room'),
    chatId: String(r.chatId ?? ''),
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: Number.isFinite(pcv) && pcv >= 0 ? pcv : 1,
    joinedByMe: true,
    kind: 'video',
  };
}

export async function joinVideoRoomApi(userId: string, roomId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/video-rooms/${encodeURIComponent(roomId)}/join`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'video_room_join');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `video_room_join HTTP ${res.status}`)
    );
  }
}

export async function leaveVideoRoomApi(userId: string, roomId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/video-rooms/${encodeURIComponent(roomId)}/leave`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'video_room_leave');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `video_room_leave HTTP ${res.status}`)
    );
  }
}

export type VoiceRoomHostAction = 'mute' | 'remove' | 'end';

export async function hostVoiceRoomActionApi(
  userId: string,
  roomId: string,
  action: VoiceRoomHostAction,
  opts?: { kind?: 'voice' | 'video'; targetUserId?: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const roomKind = opts?.kind === 'video' ? 'video' : 'voice';
  const path =
    roomKind === 'video'
      ? `/api/video-rooms/${encodeURIComponent(roomId)}/host-actions`
      : `/api/voice-rooms/${encodeURIComponent(roomId)}/host-actions`;
  const payload: Record<string, unknown> = { action };
  if (opts?.targetUserId) payload.targetUserId = String(opts.targetUserId).trim();
  const res = await fetch(`${api}${path}`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(payload),
  });
  const data = await readJsonObjectSafe(res, 'voice_room_host_action');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice_room_host_action HTTP ${res.status}`)
    );
  }
}

export type UserLookupByCircleId = {
  peerUserId: string;
  displayName: string;
  circleId: string;
  avatarUrl: string | null;
  gender?: string;
};

export type DiscoverableDmUser = {
  peerUserId: string;
  displayName: string;
  circleId: string;
  avatarUrl: string | null;
  gender?: string;
  bio?: string | null;
  /** Normalized interest tags from stored profile (server-sourced). */
  interests?: string[];
  country?: string | null;
  translationLang?: string | null;
  profileLanguages?: string | null;
  /** Recent app activity (approximate; ties into profile last active). */
  activeToday?: boolean;
  /** Last profile activity timestamp (ms). */
  lastActiveAt?: number;
  /** Account creation time (ms); used for optional tenure-style filters in discover UI. */
  createdAt?: number;
  /** Viewer already follows this peer ("Circling"). */
  isFollowing?: boolean;
  /** Public profile review count (feeds Explore ranking). */
  reviewCount?: number;
  /** Average public profile rating 1–5 when reviewCount > 0. */
  avgProfileRating?: number | null;
  age?: number | null;
  nativeLang?: string | null;
  learningLang?: string | null;
};

export type ProfileAbout = {
  location: string | null;
  languages: string | null;
  interests: string | null;
  purpose: string | null;
  occupation: string | null;
  relationship: string | null;
  website: string | null;
};

export type ProfileStats = {
  circlesJoined: number;
  dropsPosted: number;
  roomsHosted: number;
  roomsJoined: number;
  followersCount: number;
  followingCount: number;
};

export type ProfileCirclePreview = {
  slug: string;
  title: string;
  iconUrl: string | null;
  joinedAt: number;
};

export type ProfileVoicePresence = {
  roomId: string;
  title: string;
  circleSlug: string;
  circleTitle: string;
};

export type ProfileVoiceHosted = {
  title: string;
  circleSlug: string;
  startedAt: number;
};

export type ProfileActivity = {
  lastActiveAt: number;
  activeToday: boolean;
  weeklyBars: number[];
};

export type UserProfileReview = {
  id: string;
  reviewerUserId: string;
  reviewerDisplayName: string;
  rating: number;
  body: string;
  createdAt: number;
  updatedAt: number;
};

export function isUserProfileReviewEdited(review: Pick<UserProfileReview, 'createdAt' | 'updatedAt'>): boolean {
  return Number(review.updatedAt || 0) > Number(review.createdAt || 0) + 999;
}

function parseUserProfileReviewRow(row: Record<string, unknown>): UserProfileReview {
  return {
    id: String(row.id ?? ''),
    reviewerUserId: String(row.reviewerUserId ?? ''),
    reviewerDisplayName: String(row.reviewerDisplayName ?? 'Circle user'),
    rating: Number(row.rating ?? 0),
    body: String(row.body ?? ''),
    createdAt: Number(row.createdAt ?? 0),
    updatedAt: Number(row.updatedAt ?? row.createdAt ?? 0),
  };
}

export type UserStatusInsights = {
  activityGraph: {
    bars7: Array<{ dayStart: number; posts: number; messages: number; voiceJoins: number }>;
    bars30: Array<{ dayStart: number; posts: number; messages: number; voiceJoins: number }>;
  };
  persona: {
    labels: string[];
    confidence: number;
  };
  reputation: {
    composite: number;
    activityScore: number;
    reviewScore: number;
    consistencyScore: number;
    activeDays7?: number;
    actions30d?: number;
  };
  reviewsSummary: {
    avgRating: number;
    totalReviews: number;
    positive: number;
    neutral: number;
    negative: number;
  };
  aiSuggestions: string[];
  recentReviews: UserProfileReview[];
  lastActiveAt: number;
};

export type PublicUserProfile = {
  peerUserId: string;
  displayName: string;
  circleId: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  accentColor: string | null;
  gender: string;
  bio: string | null;
  joinedAt: number;
  isSelf: boolean;
  isFollowing: boolean;
  preferredLanguage: string;
  about: ProfileAbout;
  stats: ProfileStats | null;
  circles: ProfileCirclePreview[];
  voice: {
    inRoom: ProfileVoicePresence | null;
    hostedRecent: ProfileVoiceHosted[];
  };
  activity: ProfileActivity | null;
  statusInsights: UserStatusInsights | null;
};

export type ProfileFollowUser = {
  peerUserId: string;
  displayName: string;
  circleId: string;
  avatarUrl: string | null;
  gender: string;
  sinceAt: number;
};

const PROFILE_HTML_ERR = 'PROFILE_HTML_RESPONSE';

async function readJsonUserProfileBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    const low = text.trim().toLowerCase();
    if (low.startsWith('<!') || low.includes('<!doctype') || low.includes('<html')) {
      throw new Error(PROFILE_HTML_ERR);
    }
    const preview = text.slice(0, 80).replace(/\s+/g, ' ');
    throw new Error(
      `user_public_profile_non_json_response: status=${res.status} received "${preview}"`
    );
  }
}

function mapAbout(raw: unknown): ProfileAbout {
  const o = (raw || {}) as Record<string, unknown>;
  const s = (v: unknown) => (v != null && String(v).trim() ? String(v).trim() : null);
  return {
    location: s(o.location),
    languages: s(o.languages),
    interests: s(o.interests),
    purpose: s(o.purpose),
    occupation: s(o.occupation),
    relationship: s(o.relationship),
    website: s(o.website),
  };
}

function mapPublicUserProfile(data: Record<string, unknown>): PublicUserProfile {
  const p = (data.profile || {}) as Record<string, unknown>;
  const statsRaw = p.stats as Record<string, unknown> | null | undefined;
  const stats: ProfileStats | null =
    statsRaw && typeof statsRaw === 'object'
      ? {
          circlesJoined: Number(statsRaw.circlesJoined ?? 0),
          dropsPosted: Number(statsRaw.dropsPosted ?? 0),
          roomsHosted: Number(statsRaw.roomsHosted ?? 0),
          roomsJoined: Number(statsRaw.roomsJoined ?? 0),
          followersCount: Number(statsRaw.followersCount ?? 0),
          followingCount: Number(statsRaw.followingCount ?? 0),
        }
      : null;
  const circles = Array.isArray(p.circles)
    ? (p.circles as Record<string, unknown>[]).map((c) => ({
        slug: String(c.slug ?? ''),
        title: String(c.title ?? ''),
        iconUrl: c.iconUrl != null ? String(c.iconUrl) : null,
        joinedAt: Number(c.joinedAt ?? 0),
      }))
    : [];
  const voiceRaw = (p.voice || {}) as Record<string, unknown>;
  const inRaw = voiceRaw.inRoom as Record<string, unknown> | null | undefined;
  const inRoom: ProfileVoicePresence | null =
    inRaw && typeof inRaw === 'object' && inRaw.roomId
      ? {
          roomId: String(inRaw.roomId),
          title: String(inRaw.title ?? ''),
          circleSlug: String(inRaw.circleSlug ?? ''),
          circleTitle: String(inRaw.circleTitle ?? ''),
        }
      : null;
  const hostedRecent = Array.isArray(voiceRaw.hostedRecent)
    ? (voiceRaw.hostedRecent as Record<string, unknown>[]).map((r) => ({
        title: String(r.title ?? ''),
        circleSlug: String(r.circleSlug ?? ''),
        startedAt: Number(r.startedAt ?? 0),
      }))
    : [];
  const actRaw = p.activity as Record<string, unknown> | null | undefined;
  const activity: ProfileActivity | null =
    actRaw && typeof actRaw === 'object'
      ? {
          lastActiveAt: Number(actRaw.lastActiveAt ?? 0),
          activeToday: Boolean(actRaw.activeToday),
          weeklyBars: Array.isArray(actRaw.weeklyBars)
            ? (actRaw.weeklyBars as unknown[]).map((n) => Number(n ?? 0))
            : [0, 0, 0, 0, 0, 0, 0],
        }
      : null;
  const insightsRaw = p.statusInsights as Record<string, unknown> | null | undefined;
  const statusInsights: UserStatusInsights | null =
    insightsRaw && typeof insightsRaw === 'object'
      ? {
          activityGraph: {
            bars7: Array.isArray(insightsRaw.activityGraph && (insightsRaw.activityGraph as Record<string, unknown>).bars7)
              ? (((insightsRaw.activityGraph as Record<string, unknown>).bars7 as unknown[]) || []).map((b) => {
                  const row = (b || {}) as Record<string, unknown>;
                  return {
                    dayStart: Number(row.dayStart ?? 0),
                    posts: Number(row.posts ?? 0),
                    messages: Number(row.messages ?? 0),
                    voiceJoins: Number(row.voiceJoins ?? 0),
                  };
                })
              : [],
            bars30: Array.isArray(insightsRaw.activityGraph && (insightsRaw.activityGraph as Record<string, unknown>).bars30)
              ? (((insightsRaw.activityGraph as Record<string, unknown>).bars30 as unknown[]) || []).map((b) => {
                  const row = (b || {}) as Record<string, unknown>;
                  return {
                    dayStart: Number(row.dayStart ?? 0),
                    posts: Number(row.posts ?? 0),
                    messages: Number(row.messages ?? 0),
                    voiceJoins: Number(row.voiceJoins ?? 0),
                  };
                })
              : [],
          },
          persona: {
            labels: Array.isArray(insightsRaw.persona && (insightsRaw.persona as Record<string, unknown>).labels)
              ? (((insightsRaw.persona as Record<string, unknown>).labels as unknown[]) || []).map((x) => String(x))
              : [],
            confidence: Number(
              insightsRaw.persona && (insightsRaw.persona as Record<string, unknown>).confidence != null
                ? (insightsRaw.persona as Record<string, unknown>).confidence
                : 0
            ),
          },
          reputation: {
            composite: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).composite != null
                ? (insightsRaw.reputation as Record<string, unknown>).composite
                : 0
            ),
            activityScore: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).activityScore != null
                ? (insightsRaw.reputation as Record<string, unknown>).activityScore
                : 0
            ),
            reviewScore: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).reviewScore != null
                ? (insightsRaw.reputation as Record<string, unknown>).reviewScore
                : 0
            ),
            consistencyScore: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).consistencyScore != null
                ? (insightsRaw.reputation as Record<string, unknown>).consistencyScore
                : 0
            ),
            activeDays7: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).activeDays7 != null
                ? (insightsRaw.reputation as Record<string, unknown>).activeDays7
                : 0
            ),
            actions30d: Number(
              insightsRaw.reputation && (insightsRaw.reputation as Record<string, unknown>).actions30d != null
                ? (insightsRaw.reputation as Record<string, unknown>).actions30d
                : 0
            ),
          },
          reviewsSummary: {
            avgRating: Number(
              insightsRaw.reviewsSummary && (insightsRaw.reviewsSummary as Record<string, unknown>).avgRating != null
                ? (insightsRaw.reviewsSummary as Record<string, unknown>).avgRating
                : 0
            ),
            totalReviews: Number(
              insightsRaw.reviewsSummary && (insightsRaw.reviewsSummary as Record<string, unknown>).totalReviews != null
                ? (insightsRaw.reviewsSummary as Record<string, unknown>).totalReviews
                : 0
            ),
            positive: Number(
              insightsRaw.reviewsSummary && (insightsRaw.reviewsSummary as Record<string, unknown>).positive != null
                ? (insightsRaw.reviewsSummary as Record<string, unknown>).positive
                : 0
            ),
            neutral: Number(
              insightsRaw.reviewsSummary && (insightsRaw.reviewsSummary as Record<string, unknown>).neutral != null
                ? (insightsRaw.reviewsSummary as Record<string, unknown>).neutral
                : 0
            ),
            negative: Number(
              insightsRaw.reviewsSummary && (insightsRaw.reviewsSummary as Record<string, unknown>).negative != null
                ? (insightsRaw.reviewsSummary as Record<string, unknown>).negative
                : 0
            ),
          },
          aiSuggestions: Array.isArray(insightsRaw.aiSuggestions)
            ? (insightsRaw.aiSuggestions as unknown[]).map((x) => String(x))
            : [],
          recentReviews: Array.isArray(insightsRaw.recentReviews)
            ? (insightsRaw.recentReviews as Record<string, unknown>[]).map((r) => parseUserProfileReviewRow(r))
            : [],
          lastActiveAt: Number(insightsRaw.lastActiveAt ?? 0),
        }
      : null;

  return {
    peerUserId: String(p.peerUserId ?? ''),
    displayName: String(p.displayName ?? 'Circle user'),
    circleId: String(p.circleId ?? ''),
    avatarUrl: p.avatarUrl != null ? String(p.avatarUrl) : null,
    bannerUrl: p.bannerUrl != null && String(p.bannerUrl).trim() ? String(p.bannerUrl).trim() : null,
    accentColor: p.accentColor != null && String(p.accentColor).trim() ? String(p.accentColor).trim() : null,
    gender: String(p.gender ?? 'other'),
    bio: p.bio != null && String(p.bio).trim() ? String(p.bio).trim() : null,
    joinedAt: Number(p.joinedAt ?? 0),
    isSelf: Boolean(p.isSelf),
    isFollowing: Boolean(p.isFollowing),
    preferredLanguage: String(p.preferredLanguage ?? 'en').slice(0, 12),
    about: mapAbout(p.about),
    stats,
    circles,
    voice: { inRoom, hostedRecent },
    activity,
    statusInsights,
  };
}

export async function fetchUserProfileDropsApi(
  sessionUserId: string,
  targetUserId: string,
  limit = 24
): Promise<unknown[]> {
  const path = `/api/users/${encodeURIComponent(targetUserId.trim())}/drops?limit=${encodeURIComponent(String(limit))}`;
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}${path}`, { headers: sessionHeaders(sessionUserId) });
  const data = await readJsonUserProfileBody(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile drops HTTP ${res.status}`)
    );
  }
  return Array.isArray(data.items) ? data.items : [];
}

export async function blockUserApi(sessionUserId: string, targetUserId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const path = `/api/users/${encodeURIComponent(targetUserId.trim())}/block`;
  const res = await fetch(`${api}${path}`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({}),
  });
  const data = await readJsonUserProfileBody(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `block HTTP ${res.status}`)
    );
  }
}

export async function unblockUserApi(sessionUserId: string, targetUserId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const path = `/api/users/${encodeURIComponent(targetUserId.trim())}/block`;
  const res = await fetch(`${api}${path}`, {
    method: 'DELETE',
    headers: sessionHeaders(sessionUserId),
  });
  const data = await readJsonUserProfileBody(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `unblock HTTP ${res.status}`)
    );
  }
}

export async function submitModerationReportApi(
  sessionUserId: string,
  input: {
    targetType: 'user' | 'message' | 'post';
    targetId: string;
    reason: string;
    details?: string;
    reasonCode?: string;
  }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/moderation/reports`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({
      targetType: input.targetType,
      targetId: input.targetId.trim(),
      reason: input.reason.slice(0, 120),
      details: input.details?.slice(0, 1200) ?? null,
      reasonCode: input.reasonCode?.trim().slice(0, 64) || undefined,
    }),
  });
  const data = await readJsonUserProfileBody(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `report HTTP ${res.status}`)
    );
  }
}

export async function reportUserToModerationApi(
  sessionUserId: string,
  targetUserId: string,
  reason: string,
  details?: string,
  reasonCode?: string
): Promise<void> {
  await submitModerationReportApi(sessionUserId, {
    targetType: 'user',
    targetId: targetUserId,
    reason,
    details,
    reasonCode,
  });
}

export async function fetchDmPrefsApi(
  sessionUserId: string,
  peerUserId: string
): Promise<OpenDmResult> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams({ peerUserId: peerUserId.trim() });
  const res = await fetch(`${api}/api/dm/prefs?${params.toString()}`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await readJsonObjectSafe(res, 'dm_prefs');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_prefs HTTP ${res.status}`)
    );
  }
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? peerUserId),
    peerDisplayName: String(data.peerDisplayName ?? 'User'),
    peerAvatarUrl: data.peerAvatarUrl != null ? String(data.peerAvatarUrl) : null,
    peerGender: String(data.peerGender ?? 'other'),
    peerCountry: data.peerCountry != null ? String(data.peerCountry) : null,
    isSecret: Boolean(data.isSecret),
    dmPrefs: (data.dmPrefs as DmPrefsSummary) || null,
  };
}

export async function postDmPrefsApi(
  sessionUserId: string,
  peerUserId: string,
  opts: { autoDelete?: 'off' | '1d' | '7d'; disableSharing?: boolean }
): Promise<DmPrefsSummary> {
  const api = circleApiBaseUrl();
  const body: Record<string, unknown> = { peerUserId: peerUserId.trim() };
  if (opts.autoDelete != null) body.autoDelete = opts.autoDelete;
  if (opts.disableSharing != null) body.disableSharing = opts.disableSharing;
  const res = await fetch(`${api}/api/dm/prefs`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'dm_prefs_post');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_prefs POST HTTP ${res.status}`)
    );
  }
  const p = data.dmPrefs as DmPrefsSummary | undefined;
  if (!p) {
    throw new Error(apiErrorOrHttpFallback('dm_prefs_missing', 'Chat preferences missing.'));
  }
  return p;
}

export async function postDmSecretChatApi(sessionUserId: string, peerUserId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm/secret`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({ peerUserId: peerUserId.trim() }),
  });
  const data = await readJsonObjectSafe(res, 'dm_secret');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_secret HTTP ${res.status}`)
    );
  }
}

export async function postDmGiftApi(
  sessionUserId: string,
  peerUserId: string,
  opts?: { emoji?: string; note?: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm/gift`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({
      peerUserId: peerUserId.trim(),
      emoji: opts?.emoji,
      note: opts?.note,
    }),
  });
  const data = await readJsonObjectSafe(res, 'dm_gift');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_gift HTTP ${res.status}`)
    );
  }
}

export async function fetchUserPublicProfileApi(
  sessionUserId: string,
  targetUserId: string
): Promise<PublicUserProfile> {
  const path = `/api/users/${encodeURIComponent(targetUserId.trim())}/profile`;

  const requestAtBase = async (baseUrl: string): Promise<PublicUserProfile> => {
    const res = await fetch(`${baseUrl}${path}`, { headers: sessionHeaders(sessionUserId) });
    const data = await readJsonUserProfileBody(res);
    if (res.status === 404) {
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, "We couldn't find that profile.")
      );
    }
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile HTTP ${res.status}`)
      );
    }
    return mapPublicUserProfile(data);
  };

  const primaryBase = circleApiBaseUrl();
  try {
    return await requestAtBase(primaryBase);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const retryable =
      msg === PROFILE_HTML_ERR || msg.includes('user_public_profile_non_json_response');
    if (!retryable) throw e;

    const fallbackBases = localCircleApiFallbackCandidates(primaryBase);
    for (const candidate of fallbackBases) {
      try {
        return await requestAtBase(candidate);
      } catch {
        /* try next */
      }
    }

    throw new Error(
      msg === PROFILE_HTML_ERR
        ? 'Profile API unavailable: the server returned a web page instead of JSON (often a missing route or wrong host). Deploy the latest Circle server with GET /api/users/:userId/profile, or set EXPO_PUBLIC_CIRCLE_API_URL in client/.env to your Node API base URL.'
        : 'Profile API returned an unexpected response. Set EXPO_PUBLIC_CIRCLE_API_URL to your Circle API, or run the API locally on port 3004.'
    );
  }
}

export async function fetchUserProfileFollowsApi(
  sessionUserId: string,
  targetUserId: string,
  opts?: { mode?: 'following' | 'followers'; limit?: number }
): Promise<ProfileFollowUser[]> {
  const mode = opts?.mode === 'followers' ? 'followers' : 'following';
  const limit = Math.min(120, Math.max(1, Number(opts?.limit) || 60));
  const params = new URLSearchParams({ mode, limit: String(limit) });
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId.trim())}/follows?${params.toString()}`,
    {
      headers: sessionHeaders(sessionUserId),
    }
  );
  const data = await readJsonObjectSafe(res, 'user_profile_follows');
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile_follows HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.users) ? data.users : [];
  return rows.map((row) => {
    const u = row as Record<string, unknown>;
    return {
      peerUserId: String(u.peerUserId ?? ''),
      displayName: String(u.displayName ?? 'Circle user'),
      circleId: String(u.circleId ?? ''),
      avatarUrl: u.avatarUrl != null ? String(u.avatarUrl) : null,
      gender: String(u.gender ?? 'other'),
      sinceAt: Number(u.sinceAt ?? 0),
    };
  });
}

export async function fetchUserProfileReviewsApi(
  sessionUserId: string,
  targetUserId: string,
  opts?: { limit?: number; offset?: number }
): Promise<UserProfileReview[]> {
  const limit = Math.min(100, Math.max(1, Number(opts?.limit) || 20));
  const offset = Math.max(0, Number(opts?.offset) || 0);
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId.trim())}/reviews?${params.toString()}`,
    {
      headers: sessionHeaders(sessionUserId),
    }
  );
  const data = await readJsonObjectSafe(res, 'user_profile_reviews');
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile_reviews HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.reviews) ? data.reviews : [];
  return rows.map((row) => parseUserProfileReviewRow(row as Record<string, unknown>));
}

export async function postUserProfileReviewApi(
  sessionUserId: string,
  targetUserId: string,
  input: { rating: number; body: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/users/${encodeURIComponent(targetUserId.trim())}/reviews`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({
      rating: Math.max(1, Math.min(5, Math.floor(Number(input.rating) || 0))),
      body: String(input.body || '').slice(0, 400),
    }),
  });
  const data = await readJsonObjectSafe(res, 'user_profile_review_upsert');
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : '';
    if (res.status === 429 || code === 'rate_limited') {
      throw new Error('Please wait a moment before submitting again.');
    }
    if (res.status === 400 || code === 'bad_request') {
      throw new Error('Review must be at least 6 characters and use appropriate language.');
    }
    if (res.status === 403 || code === 'forbidden') {
      throw new Error('You cannot review this profile.');
    }
    throw new Error(
      apiErrorOrHttpFallback(code || undefined, `profile_review_upsert HTTP ${res.status}`)
    );
  }
}

export async function patchUserProfileReviewApi(
  sessionUserId: string,
  targetUserId: string,
  reviewId: string,
  input: { rating: number; body: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId.trim())}/reviews/${encodeURIComponent(reviewId.trim())}`,
    {
      method: 'PATCH',
      headers: sessionHeaders(sessionUserId),
      body: JSON.stringify({
        rating: Math.max(1, Math.min(5, Math.floor(Number(input.rating) || 0))),
        body: String(input.body || '').slice(0, 400),
      }),
    }
  );
  const data = await readJsonObjectSafe(res, 'user_profile_review_patch');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile_review_patch HTTP ${res.status}`)
    );
  }
}

export async function deleteUserProfileReviewApi(
  sessionUserId: string,
  targetUserId: string,
  reviewId: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/users/${encodeURIComponent(targetUserId.trim())}/reviews/${encodeURIComponent(reviewId.trim())}`,
    {
      method: 'DELETE',
      headers: sessionHeaders(sessionUserId),
    }
  );
  const data = await readJsonObjectSafe(res, 'user_profile_review_delete');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile_review_delete HTTP ${res.status}`)
    );
  }
}

/** Blocked accounts for the signed-in user (same row shape as follows lists). */
export async function fetchMyBlockedUsersApi(sessionUserId: string): Promise<ProfileFollowUser[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/me/blocked-users`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await readJsonObjectSafe(res, 'me_blocked_users');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `me_blocked_users HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.users) ? data.users : [];
  return rows.map((row) => {
    const u = row as Record<string, unknown>;
    return {
      peerUserId: String(u.peerUserId ?? ''),
      displayName: String(u.displayName ?? 'Circle user'),
      circleId: String(u.circleId ?? ''),
      avatarUrl: u.avatarUrl != null ? String(u.avatarUrl) : null,
      gender: String(u.gender ?? 'other'),
      sinceAt: Number(u.sinceAt ?? 0),
    };
  });
}

export async function discoverUsersForDmApi(
  userId: string,
  opts?: { limit?: number; search?: string; country?: string; gender?: string; language?: string }
): Promise<DiscoverableDmUser[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  if (opts?.country?.trim()) params.set('country', opts.country.trim());
  if (opts?.gender?.trim()) params.set('gender', opts.gender.trim());
  if (opts?.language?.trim()) params.set('language', opts.language.trim());
  const qs = params.toString();
  const path = `/api/users/discover${qs ? `?${qs}` : ''}`;

  const parseUsers = (data: Record<string, unknown>): DiscoverableDmUser[] => {
    const rows = Array.isArray(data.users) ? data.users : [];
    return rows.map((row) => {
      const u = row as Record<string, unknown>;
      const interestsRaw = u.interests;
      let interests: string[] | undefined;
      if (Array.isArray(interestsRaw)) {
        interests = interestsRaw.map((x) => String(x).trim()).filter(Boolean);
      }
      const bioRaw = u.bio;
      return {
        peerUserId: String(u.peerUserId ?? ''),
        displayName: String(u.displayName ?? 'Circle user'),
        circleId: String(u.circleId ?? ''),
        avatarUrl: u.avatarUrl != null ? String(u.avatarUrl) : null,
        gender: String(u.gender ?? 'other'),
        bio: bioRaw != null && String(bioRaw).trim() ? String(bioRaw).trim() : null,
        interests,
        country: u.country != null && String(u.country).trim() ? String(u.country).trim() : null,
        translationLang:
          u.translationLang != null && String(u.translationLang).trim()
            ? String(u.translationLang).trim().toLowerCase()
            : null,
        profileLanguages:
          u.profileLanguages != null && String(u.profileLanguages).trim()
            ? String(u.profileLanguages).trim()
            : null,
        activeToday: Boolean(u.activeToday),
        lastActiveAt: u.lastActiveAt != null ? Number(u.lastActiveAt) : undefined,
        createdAt: u.createdAt != null ? Number(u.createdAt) : undefined,
        isFollowing: Boolean(u.isFollowing),
        reviewCount: Number(u.reviewCount ?? 0),
        avgProfileRating:
          u.avgProfileRating != null && Number(u.reviewCount ?? 0) > 0
            ? Number(u.avgProfileRating)
            : null,
        age:
          u.age != null && Number.isFinite(Number(u.age)) && Number(u.age) >= 13 && Number(u.age) <= 120
            ? Math.floor(Number(u.age))
            : null,
        nativeLang:
          u.nativeLang != null && String(u.nativeLang).trim()
            ? String(u.nativeLang).trim().toLowerCase()
            : null,
        learningLang:
          u.learningLang != null && String(u.learningLang).trim()
            ? String(u.learningLang).trim().toLowerCase()
            : null,
      };
    });
  };

  const requestAtBase = async (baseUrl: string): Promise<DiscoverableDmUser[]> => {
    const res = await fetchWithTimeout(`${baseUrl}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'users_discover_dm');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `users_discover HTTP ${res.status}`)
      );
    }
    return parseUsers(data);
  };

  const primaryBase = circleApiBaseUrl();
  try {
    return await requestAtBase(primaryBase);
  } catch (e) {
    if (isNetworkFetchError(e)) {
      if (__DEV__) console.warn('[discoverUsersForDmApi] network', e);
      return [];
    }
    const msg = e instanceof Error ? e.message : String(e);
    const retryable =
      msg.includes('users_discover_dm_non_json_response') ||
      msg.includes('users_discover_dm_empty_response') ||
      msg.includes('users_discover HTTP 404');
    if (!retryable) throw e;

    const fallbackBases = localCircleApiFallbackCandidates(primaryBase);
    for (const candidate of fallbackBases) {
      try {
        return await requestAtBase(candidate);
      } catch {
        // Try next local candidate.
      }
    }
    throw e;
  }
}

export async function lookupUserByCircleIdApi(
  userId: string,
  circleId: string
): Promise<UserLookupByCircleId | null> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams({ circleId: circleId.trim() });
  const res = await fetch(`${api}/api/users/lookup-by-circle-id?${params.toString()}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'user_lookup_circle_id');
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `lookup HTTP ${res.status}`)
    );
  }
  const u = (data.user || {}) as Record<string, unknown>;
  return {
    peerUserId: String(u.peerUserId ?? ''),
    displayName: String(u.displayName ?? 'Circle user'),
    circleId: String(u.circleId ?? ''),
    avatarUrl: u.avatarUrl != null ? String(u.avatarUrl) : null,
    gender: String(u.gender ?? 'other'),
  };
}

export async function openPrivateChatByCircleIdApi(
  userId: string,
  circleId: string
): Promise<OpenDmResult> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-chats/by-circle-id`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ circleId: circleId.trim() }),
  });
  const data = await readJsonObjectSafe(res, 'private_chat_by_circle_id');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `private_chat HTTP ${res.status}`)
    );
  }
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? ''),
    peerDisplayName: String(data.peerDisplayName ?? 'Circle user'),
    peerGender: String(data.peerGender ?? 'other'),
  };
}

export async function openDmApi(userId: string, peerUserId: string): Promise<OpenDmResult> {
  const api = circleApiBaseUrl();
  const normalizedPeer = String(peerUserId || '').trim();
  const isSupportTarget = normalizedPeer.startsWith('support:');
  const endpoint = isSupportTarget ? '/api/support/open' : '/api/dm/open';
  const requestBody = isSupportTarget
    ? { targetUserId: normalizedPeer.slice('support:'.length).trim() }
    : { peerUserId: normalizedPeer };
  const res = await fetch(`${api}${endpoint}`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(requestBody),
  });
  const data = await readJsonObjectSafe(res, 'dm_open');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm HTTP ${res.status}`)
    );
  }
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? peerUserId),
    peerDisplayName: String(data.peerDisplayName ?? 'User'),
    peerAvatarUrl: data.peerAvatarUrl != null ? String(data.peerAvatarUrl) : null,
    peerGender: String(data.peerGender ?? 'other'),
    peerCountry: data.peerCountry != null ? String(data.peerCountry) : null,
    isSecret: Boolean(data.isSecret),
    dmPrefs: (data.dmPrefs as DmPrefsSummary) || null,
    isSupportThread: Boolean(data.isSupportThread),
    supportTargetUserId: data.supportTargetUserId != null ? String(data.supportTargetUserId) : undefined,
  };
}

/** Ensure a persistent AI assistant thread (Rivenn, AI Support, Ghost). */
export async function ensureAiAssistantApi(
  userId: string,
  targetId: string
): Promise<EnsureAiAssistantResult> {
  const api = circleApiBaseUrl();
  const target = String(targetId || '').trim();
  const res = await fetch(`${api}/api/ai-assistant/ensure`, {
    method: 'POST',
    headers: {
      ...sessionHeaders(userId),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ kind: target, targetId: target }),
  });
  const data = await readJsonObjectSafe(res, 'ai_assistant_ensure');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `ai assistant HTTP ${res.status}`
      )
    );
  }
  return {
    chatId: String(data.chatId ?? ''),
    kind: String(data.kind ?? ''),
    targetId: String(data.targetId ?? target),
    peerUserId: String(data.peerUserId ?? ''),
    peerDisplayName: String(data.peerDisplayName ?? data.title ?? 'AI'),
    title: String(data.title ?? data.peerDisplayName ?? 'AI'),
  };
}

export async function ensureOfficialBroadcastApi(
  userId: string
): Promise<EnsureOfficialBroadcastResult> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}/api/official-broadcast/ensure`, {
      method: 'POST',
      headers: {
        ...sessionHeaders(userId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    const data = await readJsonObjectSafe(res, 'official_broadcast_ensure');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official broadcast HTTP ${res.status}`
        )
      );
    }
    return {
      chatId: String(data.chatId ?? ''),
      peerUserId: String(data.peerUserId ?? ''),
      peerDisplayName: String(data.peerDisplayName ?? data.title ?? 'Circle Official'),
      title: String(data.title ?? data.peerDisplayName ?? 'Circle Official'),
      peerAvatarUrl: data.peerAvatarUrl != null ? String(data.peerAvatarUrl) : null,
      peerGender: String(data.peerGender ?? 'other'),
      lastActivityAt: Number(data.lastActivityAt ?? Date.now()),
      lastMessageText: String(data.lastMessageText ?? ''),
      unreadCount: Math.max(0, Math.floor(Number(data.unreadCount ?? 0))),
      isOfficialBroadcast: Boolean(data.isOfficialBroadcast ?? true),
      readOnly: Boolean(data.readOnly ?? true),
    };
  });
}

export async function fetchOfficialBroadcastComposeAccessApi(
  userId: string
): Promise<OfficialBroadcastComposeAccess> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}/api/official-broadcast/compose-access`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'official_broadcast_compose');
    if (!res.ok) {
      return { canCompose: false, isOfficialAccount: false };
    }
    return {
      canCompose: Boolean(data.canCompose),
      isOfficialAccount: Boolean(data.isOfficialAccount),
    };
  });
}

export async function fetchOfficialComposeChatApi(userId: string): Promise<OfficialComposeChatResult> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}/api/official-broadcast/compose-chat`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'official_broadcast_compose_chat');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official compose chat HTTP ${res.status}`
        )
      );
    }
    return {
      chatId: String(data.chatId ?? ''),
      peerUserId: String(data.peerUserId ?? ''),
      peerDisplayName: String(data.peerDisplayName ?? data.title ?? 'Circle Official'),
      title: String(data.title ?? data.peerDisplayName ?? 'Circle Official'),
    };
  });
}

export async function sendOfficialBroadcastApi(
  userId: string,
  opts: { body: Record<string, unknown>; userIds?: string[] }
): Promise<OfficialBroadcastSendResult> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}/api/official-broadcast/send`, {
      method: 'POST',
      headers: {
        ...sessionHeaders(userId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        body: opts.body,
        userIds: opts.userIds,
      }),
    });
    const data = await readJsonObjectSafe(res, 'official_broadcast_send');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official broadcast send HTTP ${res.status}`
        )
      );
    }
    return {
      ok: Boolean(data.ok),
      sent: Number(data.sent ?? 0),
      totalTargets: Number(data.totalTargets ?? 0),
      message:
        data.message && typeof data.message === 'object'
          ? (data.message as Record<string, unknown>)
          : undefined,
    };
  });
}

export type OfficialAnnouncementFeedback = {
  rating: 'useful' | 'useless' | null;
  feedbackText: string | null;
};

export async function fetchOfficialAnnouncementFeedbackApi(
  userId: string,
  messageId: string
): Promise<OfficialAnnouncementFeedback> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(
      `${api}/api/official-broadcast/feedback/${encodeURIComponent(messageId)}`,
      { headers: sessionHeaders(userId) }
    );
    const data = await readJsonObjectSafe(res, 'official_feedback_get');
    if (!res.ok) {
      return { rating: null, feedbackText: null };
    }
    const ratingRaw = typeof data.rating === 'string' ? data.rating.trim().toLowerCase() : '';
    const rating =
      ratingRaw === 'useful' || ratingRaw === 'useless' ? (ratingRaw as 'useful' | 'useless') : null;
    return {
      rating,
      feedbackText: typeof data.feedbackText === 'string' ? data.feedbackText : null,
    };
  });
}

export async function saveOfficialAnnouncementFeedbackApi(
  userId: string,
  opts: { messageId: string; rating: 'useful' | 'useless'; feedbackText?: string }
): Promise<OfficialAnnouncementFeedback> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}/api/official-broadcast/feedback`, {
      method: 'POST',
      headers: {
        ...sessionHeaders(userId),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messageId: opts.messageId,
        rating: opts.rating,
        feedbackText: opts.feedbackText ?? '',
      }),
    });
    const data = await readJsonObjectSafe(res, 'official_feedback_post');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official feedback HTTP ${res.status}`
        )
      );
    }
    const ratingRaw = typeof data.rating === 'string' ? data.rating.trim().toLowerCase() : opts.rating;
    return {
      rating: ratingRaw === 'useful' || ratingRaw === 'useless' ? ratingRaw : opts.rating,
      feedbackText:
        typeof data.feedbackText === 'string'
          ? data.feedbackText
          : opts.feedbackText?.trim()
            ? opts.feedbackText.trim()
            : null,
    };
  });
}

export async function deleteOfficialAnnouncementApi(
  userId: string,
  messageId: string
): Promise<{ ok: boolean; chatId: string; messageId: string }> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(
      `${api}/api/official-broadcast/posts/${encodeURIComponent(messageId)}`,
      {
        method: 'DELETE',
        headers: sessionHeaders(userId),
      }
    );
    const data = await readJsonObjectSafe(res, 'official_post_delete');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official post delete HTTP ${res.status}`
        )
      );
    }
    return {
      ok: Boolean(data.ok),
      chatId: String(data.chatId ?? ''),
      messageId: String(data.messageId ?? messageId),
    };
  });
}

export async function editOfficialAnnouncementApi(
  userId: string,
  messageId: string,
  text: string
): Promise<ServerMessage> {
  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(
      `${api}/api/official-broadcast/posts/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: {
          ...sessionHeaders(userId),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      }
    );
    const data = await readJsonObjectSafe(res, 'official_post_edit');
    if (!res.ok) {
      throw new Error(
        apiErrorOrHttpFallback(
          typeof data.error === 'string' ? data.error : undefined,
          `official post edit HTTP ${res.status}`
        )
      );
    }
    if (!data.message || typeof data.message !== 'object') {
      throw new Error('No message in official post edit response');
    }
    const msg = data.message as Record<string, unknown>;
    if ('editedAt' in msg) delete msg.editedAt;
    return msg as ServerMessage;
  });
}

export async function listPrivateDmChatsApi(
  userId: string,
  opts?: { limit?: number; search?: string }
): Promise<PrivateDmChat[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  const qs = params.toString();
  const path = `/api/dm${qs ? `?${qs}` : ''}`;

  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'dm_list');
    if (!res.ok) {
      if (res.status === 404 && String(data.error).trim() === 'not_found') {
        return [];
      }
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_list HTTP ${res.status}`)
      );
    }
    const rows = Array.isArray(data.chats) ? data.chats : [];
    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        chatId: String(r.chatId ?? ''),
        peerUserId: String(r.peerUserId ?? ''),
        peerDisplayName: String(r.peerDisplayName ?? 'Circle user'),
        peerAvatarUrl: r.peerAvatarUrl != null ? String(r.peerAvatarUrl) : null,
        peerGender: String(r.peerGender ?? 'other'),
        peerCircleId:
          r.peerCircleId != null && String(r.peerCircleId).trim()
            ? String(r.peerCircleId).trim()
            : r.peer_circle_id != null && String(r.peer_circle_id).trim()
              ? String(r.peer_circle_id).trim()
              : null,
        lastActivityAt: Number(r.lastActivityAt ?? 0),
        lastMessageText: String(r.lastMessageText ?? ''),
        unreadCount: Math.max(0, Math.floor(Number(r.unreadCount ?? r.unread_count ?? 0))),
        isSupportThread: Boolean(r.isSupportThread),
        supportTargetUserId: r.supportTargetUserId != null ? String(r.supportTargetUserId) : undefined,
        isOfficialBroadcast: Boolean(r.isOfficialBroadcast),
        readOnly: Boolean(r.readOnly),
      };
    }).filter((c) => c.isOfficialBroadcast || !isHiddenSystemDmPeer(c.peerUserId));
  });
}

/** Persist removing a 1:1 DM from the list (server). No-op if there is no DM row yet (404). */
export async function hideDmFromListApi(sessionUserId: string, peerUserId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm/hide`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({ peerUserId: peerUserId.trim() }),
  });
  const data = await readJsonObjectSafe(res, 'dm_hide');
  if (res.status === 404) {
    return;
  }
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `dm_hide HTTP ${res.status}`)
    );
  }
}

export async function markChatReadApi(userId: string, chatId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/mark-read`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  if (res.status === 404) {
    return;
  }
  const data = await readJsonObjectSafe(res, 'mark_read');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `mark_read HTTP ${res.status}`)
    );
  }
}

export type UserGroupListItem = {
  groupId: string;
  chatId: string;
  title: string;
  memberCount: number;
  lastActivityAt: number;
  lastMessageText: string;
  unreadCount: number;
};

export type UserGroupContext = {
  groupId: string;
  chatId: string;
  title: string;
  memberCount: number;
  isMember: boolean;
  isCreator?: boolean;
  creatorUserId?: string | null;
};

export type UserGroupMemberRow = {
  userId: string;
  displayName: string;
  circleId: string | null;
  avatarUrl: string | null;
  gender: string;
};

export async function listUserGroupsApi(userId: string, opts?: { limit?: number }): Promise<UserGroupListItem[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const path = `/api/user-groups${qs ? `?${qs}` : ''}`;

  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'user_groups_list');
    if (!res.ok) {
      if (res.status === 404 && String(data.error).trim() === 'not_found') {
        return [];
      }
      throw new Error(
        apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `user_groups HTTP ${res.status}`)
      );
    }
    const rows = Array.isArray(data.groups) ? data.groups : [];
    return rows.map((row) => {
      const r = row as Record<string, unknown>;
      return {
        groupId: String(r.groupId ?? r.group_id ?? ''),
        chatId: String(r.chatId ?? r.chat_id ?? ''),
        title: String(r.title ?? 'Group'),
        memberCount: Number(r.memberCount ?? r.member_count ?? 0),
        lastActivityAt: Number(r.lastActivityAt ?? r.last_activity_at ?? 0),
        lastMessageText: String(r.lastMessageText ?? r.last_message_text ?? ''),
        unreadCount: Math.max(0, Math.floor(Number(r.unreadCount ?? r.unread_count ?? 0))),
      };
    });
  });
}

export async function fetchUserGroupContextApi(userId: string, chatId: string): Promise<UserGroupContext> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups/by-chat/${encodeURIComponent(chatId)}/context`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'user_group_context');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `group ctx HTTP ${res.status}`)
    );
  }
  return {
    groupId: String(data.groupId ?? ''),
    chatId: String(data.chatId ?? ''),
    title: String(data.title ?? 'Group'),
    memberCount: Number(data.memberCount ?? 0),
    isMember: Boolean(data.isMember),
    isCreator: Boolean(data.isCreator),
    creatorUserId:
      data.creatorUserId != null
        ? String(data.creatorUserId).trim() || null
        : data.creator_user_id != null
          ? String(data.creator_user_id).trim() || null
          : null,
  };
}

export async function listUserGroupMembersApi(
  userId: string,
  chatId: string
): Promise<UserGroupMemberRow[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups/by-chat/${encodeURIComponent(chatId)}/members`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'user_group_members');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `members HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.members) ? data.members : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      userId: String(r.userId ?? r.user_id ?? ''),
      displayName: String(r.displayName ?? r.display_name ?? 'Member'),
      circleId: (() => {
        const id = r.circleId ?? r.circle_id;
        const s = id != null ? String(id).trim() : '';
        return s || null;
      })(),
      avatarUrl: (() => {
        const u = r.avatarUrl ?? r.avatar_url;
        const s = u != null ? String(u).trim() : '';
        return s || null;
      })(),
      gender: String(r.gender ?? 'other').trim().toLowerCase(),
    };
  });
}

export type ChatMemberRow = {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
};

export async function listChatMembersApi(userId: string, chatId: string): Promise<ChatMemberRow[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/members`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'chat_members');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `members HTTP ${res.status}`)
    );
  }
  const rows = Array.isArray(data.members) ? data.members : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    return {
      userId: String(r.userId ?? r.user_id ?? ''),
      displayName: String(r.displayName ?? r.display_name ?? 'Member'),
      avatarUrl: (() => {
        const u = r.avatarUrl ?? r.avatar_url;
        const s = u != null ? String(u).trim() : '';
        return s || null;
      })(),
    };
  });
}

export async function renameUserGroupApi(userId: string, chatId: string, title: string): Promise<{ title: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups/by-chat/${encodeURIComponent(chatId)}`, {
    method: 'PATCH',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: title.trim() }),
  });
  const data = await readJsonObjectSafe(res, 'user_groups_rename');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `rename group HTTP ${res.status}`)
    );
  }
  return { title: String(data.title ?? 'Group') };
}

export async function createUserGroupApi(
  userId: string,
  body: { title: string; memberCircleIds: string[] }
): Promise<{ groupId: string; chatId: string; title: string; memberCount: number }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'user_groups_create');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `create group HTTP ${res.status}`)
    );
  }
  return {
    groupId: String(data.groupId ?? ''),
    chatId: String(data.chatId ?? ''),
    title: String(data.title ?? 'Group'),
    memberCount: Number(data.memberCount ?? 0),
  };
}

export async function addUserGroupMemberByCircleIdApi(
  userId: string,
  chatId: string,
  circleId: string
): Promise<{ memberCount: number }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups/by-chat/${encodeURIComponent(chatId)}/members`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ circleId }),
  });
  const data = await readJsonObjectSafe(res, 'user_groups_add');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `add member HTTP ${res.status}`)
    );
  }
  return { memberCount: Number(data.memberCount ?? 0) };
}

export async function leaveUserGroupApi(userId: string, chatId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/user-groups/by-chat/${encodeURIComponent(chatId)}/leave`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'user_groups_leave');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `leave group HTTP ${res.status}`)
    );
  }
}
