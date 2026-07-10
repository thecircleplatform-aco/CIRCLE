import { sessionHeaders } from '../circleSession';
import { circleApiBaseUrl } from '../circleApiEnv';
import { withCircleApiLocalFallback } from '../circleApiFetch';
import { apiErrorOrHttpFallback } from '../apiUserFacingError';
import { fetchWithTimeout, isNetworkFetchError, readJsonObjectSafe } from '../httpJson';
import type {
  CreatePrivateCircleInput,
  PrivateCircleContext,
  PrivateCircleEvent,
  PrivateCircleMember,
  PrivateCircleNote,
  PrivateCircleSummary,
} from './types';

function mapSummary(raw: Record<string, unknown>): PrivateCircleSummary {
  return {
    id: String(raw.id ?? ''),
    communityCircleId: String(raw.communityCircleId ?? ''),
    title: String(raw.title ?? 'Private Circle'),
    description: String(raw.description ?? ''),
    iconUrl: raw.iconUrl != null ? String(raw.iconUrl) : null,
    bannerUrl: raw.bannerUrl != null ? String(raw.bannerUrl) : null,
    groupType: String(raw.groupType ?? 'friend_group') as PrivateCircleSummary['groupType'],
    category: String(raw.category ?? 'general'),
    primaryLanguage: String(raw.primaryLanguage ?? 'en'),
    languages: Array.isArray(raw.languages) ? raw.languages.map(String) : [],
    visibility: String(raw.visibility ?? 'private') as PrivateCircleSummary['visibility'],
    circleKind: String(raw.circleKind ?? 'private') as PrivateCircleSummary['circleKind'],
    memberCount: Number(raw.memberCount ?? 0),
    trustScore: Number(raw.trustScore ?? 0),
    voiceRoomsEnabled: Boolean(raw.voiceRoomsEnabled),
    generalChatId: raw.generalChatId != null ? String(raw.generalChatId) : null,
    lastActivityAt: raw.lastActivityAt != null ? Number(raw.lastActivityAt) : undefined,
    viewerRole: raw.viewerRole != null ? (String(raw.viewerRole) as PrivateCircleSummary['viewerRole']) : null,
    isMember: raw.isMember != null ? Boolean(raw.isMember) : undefined,
  };
}

export async function listPrivateCirclesApi(
  userId: string,
  opts?: { limit?: number }
): Promise<PrivateCircleSummary[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const path = `/api/private-circles${qs ? `?${qs}` : ''}`;

  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'private_circles_list');
    if (!res.ok) {
      throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `list HTTP ${res.status}`));
    }
    const rows = Array.isArray(data.circles) ? data.circles : [];
    return rows.map((r) => mapSummary(r as Record<string, unknown>));
  });
}

export async function discoverPublicPrivateCirclesApi(
  userId: string,
  opts?: { limit?: number; search?: string; language?: string; category?: string }
): Promise<PrivateCircleSummary[]> {
  try {
    const api = circleApiBaseUrl();
    const params = new URLSearchParams();
    if (opts?.limit) params.set('limit', String(opts.limit));
    if (opts?.search) params.set('search', opts.search);
    if (opts?.language) params.set('language', opts.language);
    if (opts?.category) params.set('category', opts.category);
    const res = await fetchWithTimeout(`${api}/api/private-circles/discover?${params}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'private_circles_discover');
    if (!res.ok) {
      throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `discover HTTP ${res.status}`));
    }
    const rows = Array.isArray(data.circles) ? data.circles : [];
    return rows.map((r) => mapSummary(r as Record<string, unknown>));
  } catch (err) {
    if (__DEV__) console.warn('[discoverPublicPrivateCirclesApi]', err);
    if (isNetworkFetchError(err)) return [];
    throw err;
  }
}

export async function createPrivateCircleApi(
  userId: string,
  input: CreatePrivateCircleInput
): Promise<{
  privateCircleId: string;
  communityCircleId: string;
  generalChatId: string;
  defaultInviteCode: string;
}> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await readJsonObjectSafe(res, 'private_circles_create');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `create HTTP ${res.status}`));
  }
  return {
    privateCircleId: String(data.privateCircleId ?? ''),
    communityCircleId: String(data.communityCircleId ?? ''),
    generalChatId: String(data.generalChatId ?? ''),
    defaultInviteCode: String(data.defaultInviteCode ?? ''),
  };
}

export async function fetchPrivateCircleContextApi(
  userId: string,
  privateCircleId: string
): Promise<PrivateCircleContext> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/context`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'private_circle_context');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `context HTTP ${res.status}`));
  }
  const base = mapSummary(data as Record<string, unknown>);
  const channels = Array.isArray(data.channels) ? data.channels : [];
  return {
    ...base,
    ageRestriction: String(data.ageRestriction ?? 'none'),
    aiModerationEnabled: Boolean(data.aiModerationEnabled),
    invitePolicy: String(data.invitePolicy ?? 'owner_approval'),
    messagePermissions: String(data.messagePermissions ?? 'all_members'),
    spamScore: Number(data.spamScore ?? 0),
    onboardingCompleted: Boolean(data.onboardingCompleted),
    isMember: Boolean(data.isMember),
    canUpgrade: Boolean(data.canUpgrade),
    upgradeEligible: Boolean(data.upgradeEligible),
    channels: channels.map((ch) => {
      const c = ch as Record<string, unknown>;
      return {
        id: String(c.id ?? ''),
        chatId: String(c.chatId ?? ''),
        channelKind: String(c.channelKind ?? 'general') as PrivateCircleContext['channels'][0]['channelKind'],
        title: String(c.title ?? ''),
        sortOrder: Number(c.sortOrder ?? 0),
        isLocked: Boolean(c.isLocked),
        slowModeSeconds: Number(c.slowModeSeconds ?? 0),
        postingPermission: String(c.postingPermission ?? 'all_members'),
      };
    }),
  };
}

export async function listPrivateCircleMembersApi(
  userId: string,
  privateCircleId: string
): Promise<PrivateCircleMember[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/members`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'private_circle_members');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `members HTTP ${res.status}`));
  }
  const rows = Array.isArray(data.members) ? data.members : [];
  return rows.map((m) => {
    const r = m as Record<string, unknown>;
    return {
      userId: String(r.userId ?? ''),
      displayName: String(r.displayName ?? 'Member'),
      circleId: r.circleId != null ? String(r.circleId) : null,
      avatarUrl: r.avatarUrl != null ? String(r.avatarUrl) : null,
      roleKey: String(r.roleKey ?? 'verified_member') as PrivateCircleMember['roleKey'],
      joinedAt: Number(r.joinedAt ?? 0),
      mutedUntil: r.mutedUntil != null ? Number(r.mutedUntil) : null,
    };
  });
}

export async function joinPublicPrivateCircleApi(userId: string, privateCircleId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/join-public`,
    { method: 'POST', headers: sessionHeaders(userId), body: '{}' }
  );
  const data = await readJsonObjectSafe(res, 'pc_join_public');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `join HTTP ${res.status}`));
  }
}

export async function joinPrivateCircleByInviteApi(userId: string, inviteCode: string): Promise<string> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/join`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteCode }),
  });
  const data = await readJsonObjectSafe(res, 'private_circle_join');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `join HTTP ${res.status}`));
  }
  return String(data.privateCircleId ?? '');
}

export async function applyPrivateCircleUpgradeApi(userId: string, privateCircleId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/upgrade`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'private_circle_upgrade');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `upgrade HTTP ${res.status}`));
  }
}

export async function listPrivateCircleEventsApi(
  userId: string,
  privateCircleId: string
): Promise<PrivateCircleEvent[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/events`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'private_circle_events');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `events HTTP ${res.status}`));
  }
  const rows = Array.isArray(data.events) ? data.events : [];
  return rows.map((e) => {
    const r = e as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      title: String(r.title ?? ''),
      description: String(r.description ?? ''),
      startsAt: Number(r.startsAt ?? 0),
      endsAt: r.endsAt != null ? Number(r.endsAt) : null,
      channelId: r.channelId != null ? String(r.channelId) : null,
    };
  });
}

export async function listPrivateCircleNotesApi(
  userId: string,
  privateCircleId: string
): Promise<PrivateCircleNote[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/notes`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'private_circle_notes');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `notes HTTP ${res.status}`));
  }
  const rows = Array.isArray(data.notes) ? data.notes : [];
  return rows.map((n) => {
    const r = n as Record<string, unknown>;
    return {
      id: String(r.id ?? ''),
      title: String(r.title ?? ''),
      body: String(r.body ?? ''),
      isPinned: Boolean(r.isPinned),
      authorName: String(r.authorName ?? ''),
      createdAt: Number(r.createdAt ?? 0),
    };
  });
}

export async function startPrivateCircleVoiceRoomApi(
  userId: string,
  privateCircleId: string,
  opts?: { kind?: 'voice' | 'video'; title?: string }
): Promise<{ roomId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/voice-rooms/start`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify(opts ?? {}),
    }
  );
  const data = await readJsonObjectSafe(res, 'pc_voice_start');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `voice HTTP ${res.status}`));
  }
  return { roomId: String(data.roomId ?? '') };
}

/** App routing prefix for private circle hub. */
export function privateCircleRouteId(privateCircleId: string): string {
  return `private-circle:${privateCircleId}`;
}

export function parsePrivateCircleRouteId(prefixed: string): string | null {
  if (!prefixed.startsWith('private-circle:')) return null;
  const id = prefixed.slice('private-circle:'.length).trim();
  return id.length > 0 ? id : null;
}

export type PrivateCircleMediaItem = {
  messageId: string;
  chatId: string;
  type: 'image' | 'video';
  mediaUrl: string;
  thumbUrl: string | null;
  createdAt: number;
  channelTitle: string;
  channelKind: string;
};

export async function listPrivateCircleMediaApi(
  userId: string,
  privateCircleId: string,
  opts?: { limit?: number }
): Promise<PrivateCircleMediaItem[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/media?${params}`,
    { headers: sessionHeaders(userId) }
  );
  const data = await readJsonObjectSafe(res, 'pc_media');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `media HTTP ${res.status}`));
  }
  const rows = Array.isArray(data.media) ? data.media : [];
  return rows.map((m) => {
    const r = m as Record<string, unknown>;
    return {
      messageId: String(r.messageId ?? ''),
      chatId: String(r.chatId ?? ''),
      type: String(r.type) === 'video' ? 'video' : 'image',
      mediaUrl: String(r.mediaUrl ?? ''),
      thumbUrl: r.thumbUrl != null ? String(r.thumbUrl) : null,
      createdAt: Number(r.createdAt ?? 0),
      channelTitle: String(r.channelTitle ?? ''),
      channelKind: String(r.channelKind ?? ''),
    };
  });
}

export async function reorderPrivateCircleChannelsApi(
  userId: string,
  privateCircleId: string,
  order: { id: string; sortOrder: number }[]
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/channels/reorder`,
    {
      method: 'PATCH',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    }
  );
  const data = await readJsonObjectSafe(res, 'pc_reorder');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `reorder HTTP ${res.status}`));
  }
}

export async function updatePrivateCircleChannelApi(
  userId: string,
  privateCircleId: string,
  channelId: string,
  patch: {
    title?: string;
    isLocked?: boolean;
    slowModeSeconds?: number;
    postingPermission?: string;
  }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/channels/${encodeURIComponent(channelId)}`,
    {
      method: 'PATCH',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }
  );
  const data = await readJsonObjectSafe(res, 'pc_channel_patch');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `channel HTTP ${res.status}`));
  }
}

export async function setPrivateCircleMemberRoleApi(
  userId: string,
  privateCircleId: string,
  targetUserId: string,
  roleKey: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/members/${encodeURIComponent(targetUserId)}/role`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ roleKey }),
    }
  );
  const data = await readJsonObjectSafe(res, 'pc_role');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `role HTTP ${res.status}`));
  }
}

export async function createPrivateCircleEventApi(
  userId: string,
  privateCircleId: string,
  body: { title: string; description?: string; startsAt?: number; channelId?: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/events`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'pc_event_create');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `event HTTP ${res.status}`));
  }
}

export async function createPrivateCircleNoteApi(
  userId: string,
  privateCircleId: string,
  body: { title?: string; body: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/private-circles/${encodeURIComponent(privateCircleId)}/notes`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'pc_note_create');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `note HTTP ${res.status}`));
  }
}
