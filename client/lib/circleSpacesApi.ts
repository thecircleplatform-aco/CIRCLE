import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './voiceSend';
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
    throw new Error(typeof data.error === 'string' ? data.error : `context HTTP ${res.status}`);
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
    throw new Error(data.error || `join HTTP ${res.status}`);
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
    throw new Error(data.error || `leave HTTP ${res.status}`);
  }
}

export type OpenDmResult = {
  chatId: string;
  peerUserId: string;
  peerDisplayName: string;
  peerAvatarUrl?: string | null;
  peerGender?: string;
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
};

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
    throw new Error(typeof data.error === 'string' ? data.error : `discover HTTP ${res.status}`);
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
    throw new Error(typeof data.error === 'string' ? data.error : `voice_rooms HTTP ${res.status}`);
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
    throw new Error(typeof data.error === 'string' ? data.error : `voice_room_start HTTP ${res.status}`);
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
    throw new Error(typeof data.error === 'string' ? data.error : `voice_room_join HTTP ${res.status}`);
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
    throw new Error(typeof data.error === 'string' ? data.error : `voice_room_leave HTTP ${res.status}`);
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
};

export async function discoverUsersForDmApi(
  userId: string,
  opts?: { limit?: number; search?: string }
): Promise<DiscoverableDmUser[]> {
  const params = new URLSearchParams();
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.search) params.set('search', opts.search);
  const qs = params.toString();
  const path = `/api/users/discover${qs ? `?${qs}` : ''}`;

  const parseUsers = (data: Record<string, unknown>): DiscoverableDmUser[] => {
    const rows = Array.isArray(data.users) ? data.users : [];
    return rows.map((row) => {
      const u = row as Record<string, unknown>;
      return {
        peerUserId: String(u.peerUserId ?? ''),
        displayName: String(u.displayName ?? 'Circle user'),
        circleId: String(u.circleId ?? ''),
        avatarUrl: u.avatarUrl != null ? String(u.avatarUrl) : null,
        gender: String(u.gender ?? 'other'),
      };
    });
  };

  const requestAtBase = async (baseUrl: string): Promise<DiscoverableDmUser[]> => {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: sessionHeaders(userId),
    });
    const data = await readJsonObjectSafe(res, 'users_discover_dm');
    if (!res.ok) {
      const err = typeof data.error === 'string' ? data.error : `users_discover HTTP ${res.status}`;
      throw new Error(err);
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
    const err = typeof data.error === 'string' ? data.error : `lookup HTTP ${res.status}`;
    throw new Error(err);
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
    throw new Error(typeof data.error === 'string' ? data.error : `private_chat HTTP ${res.status}`);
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
  const res = await fetch(`${api}/api/dm/open`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ peerUserId }),
  });
  const data = await readJsonObjectSafe(res, 'dm_open');
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `dm HTTP ${res.status}`);
  }
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? peerUserId),
    peerDisplayName: String(data.peerDisplayName ?? 'User'),
    peerAvatarUrl: data.peerAvatarUrl != null ? String(data.peerAvatarUrl) : null,
    peerGender: String(data.peerGender ?? 'other'),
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
    throw new Error(typeof data.error === 'string' ? data.error : `dm_list HTTP ${res.status}`);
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
    };
  });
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
    throw new Error(typeof data.error === 'string' ? data.error : `mark_read HTTP ${res.status}`);
  }
}
