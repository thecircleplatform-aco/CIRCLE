import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';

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
};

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

export type PrivateDmChat = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  peerAvatarUrl: string | null;
  peerGender?: string;
  lastActivityAt: number;
  lastMessageText: string;
  /** Messages from others after your read cursor (server); absent on older responses → 0. */
  unreadCount?: number;
  isSupportThread?: boolean;
  supportTargetUserId?: string;
};

export type VoiceRoomParticipantPreview = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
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
};

export async function discoverCirclesApi(
  userId: string,
  opts?: { limit?: number; search?: string }
): Promise<DiscoverCircle[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  const qs = params.toString();
  const res = await fetch(`${api}/api/circles${qs ? `?${qs}` : ''}`, {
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
    };
  });
}

/** Active voice rooms from `voice_rooms` (group calls), not chat message activity. */
export async function fetchActiveVoiceRoomsApi(
  userId: string,
  opts?: { limit?: number }
): Promise<LiveVoiceRoom[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/voice-rooms/active${qs ? `?${qs}` : ''}`, {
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
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Voice Room'),
    chatId: String(r.chatId ?? ''),
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: 1,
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
  return {
    roomId: String(r.roomId ?? ''),
    circleId: String(r.circleId ?? ''),
    slug: String(r.slug ?? ''),
    circleTitle: String(r.circleTitle ?? 'Circle'),
    title: String(r.title ?? 'Video Room'),
    chatId: String(r.chatId ?? ''),
    hostUserId: String(r.hostUserId ?? ''),
    startedAt: Number(r.startedAt ?? 0),
    participantCount: 1,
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
  /** Account creation time (ms); used for optional tenure-style filters in discover UI. */
  createdAt?: number;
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
        createdAt: u.createdAt != null ? Number(u.createdAt) : undefined,
      };
    });
  };

  const requestAtBase = async (baseUrl: string): Promise<DiscoverableDmUser[]> => {
    const res = await fetch(`${baseUrl}${path}`, {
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
    const msg = e instanceof Error ? e.message : String(e);
    const retryable =
      msg.includes('users_discover_dm_non_json_response') ||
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

export async function listPrivateDmChatsApi(
  userId: string,
  opts?: { limit?: number; search?: string }
): Promise<PrivateDmChat[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  const qs = params.toString();
  const res = await fetch(`${api}/api/dm${qs ? `?${qs}` : ''}`, {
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
      lastActivityAt: Number(r.lastActivityAt ?? 0),
      lastMessageText: String(r.lastMessageText ?? ''),
      unreadCount: Math.max(0, Math.floor(Number(r.unreadCount ?? r.unread_count ?? 0))),
      isSupportThread: Boolean(r.isSupportThread),
      supportTargetUserId: r.supportTargetUserId != null ? String(r.supportTargetUserId) : undefined,
    };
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
};

export async function listUserGroupsApi(userId: string, opts?: { limit?: number }): Promise<UserGroupListItem[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const res = await fetch(`${api}/api/user-groups${qs ? `?${qs}` : ''}`, {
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
  };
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
