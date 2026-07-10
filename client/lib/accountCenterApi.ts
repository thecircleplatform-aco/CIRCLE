import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';
import { circleApiBaseUrl } from './circleApiEnv';
import { normalizeUserGender, type UserGender } from './userGender';
import type { DropPost } from './dropsApi';

export type AudienceValue = 'everyone' | 'followers' | 'nobody';

/** Instant You-tab shell from cached auth while `/account/center` loads. */
export function accountCenterSnapshotFromSession(session: {
  userId: string;
  displayName?: string | null;
  chatId?: string | null;
  circleId?: string | null;
  email?: string | null;
  isVerified?: boolean;
  avatarUrl?: string | null;
  bio?: string | null;
  gender?: string | null;
  profileBannerUrl?: string | null;
} | null | undefined): AccountCenterSnapshot | null {
  const userId = session?.userId?.trim();
  if (!userId) return null;
  const gender = normalizeUserGender(session?.gender);
  return {
    user: {
      userId,
      displayName: session?.displayName?.trim() || 'Circle user',
      circleId: session?.circleId?.trim() || null,
      email: session?.email?.trim() || null,
      isVerified: Boolean(session?.isVerified),
      avatarUrl: session?.avatarUrl?.trim() || null,
      bio: session?.bio?.trim() || '',
      gender,
      profileBannerUrl: session?.profileBannerUrl?.trim() || null,
      profileAccent: null,
      profileLocation: '',
      profileLanguages: '',
      profileInterests: '',
      profilePurpose: '',
      profileOccupation: '',
      profileRelationship: '',
      profileWebsite: '',
      profilePrivacy: {},
    },
    privacy: {
      whoCanMessage: 'everyone',
      whoCanInvite: 'everyone',
      profileVisibility: 'everyone',
      readReceipts: true,
      blockedUsersCount: 0,
    },
    notifications: {
      messages: true,
      circleActivity: true,
      voiceRoomReminders: true,
      mentions: true,
      emailNotifications: false,
    },
  };
}

export type AccountCenterSnapshot = {
  user: {
    userId: string;
    displayName: string;
    circleId: string | null;
    email: string | null;
    isVerified: boolean;
    avatarUrl: string | null;
    bio: string;
    gender: UserGender;
    age?: number | null;
    profileBannerUrl?: string | null;
    profileAccent?: string | null;
    profileLocation?: string;
    profileLanguages?: string;
    profileInterests?: string;
    profilePurpose?: string;
    profileOccupation?: string;
    profileRelationship?: string;
    profileWebsite?: string;
    profilePrivacy?: Record<string, string>;
    preferredLanguage?: string;
  };
  privacy: {
    whoCanMessage: AudienceValue;
    whoCanInvite: AudienceValue;
    profileVisibility: AudienceValue;
    readReceipts: boolean;
    blockedUsersCount: number;
  };
  notifications: {
    messages: boolean;
    circleActivity: boolean;
    voiceRoomReminders: boolean;
    mentions: boolean;
    emailNotifications: boolean;
  };
};

function toAudience(value: unknown): AudienceValue {
  const v = String(value || '').toLowerCase();
  if (v === 'followers') return 'followers';
  if (v === 'nobody') return 'nobody';
  return 'everyone';
}

export async function fetchAccountCenter(userId: string): Promise<AccountCenterSnapshot> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'account_center');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `account HTTP ${res.status}`)
    );
  const user = (data.user as Record<string, unknown> | undefined) ?? {};
  const privacy = (data.privacy as Record<string, unknown> | undefined) ?? {};
  const notifications = (data.notifications as Record<string, unknown> | undefined) ?? {};
  return {
    user: {
      userId: String(user.userId ?? userId),
      displayName: String(user.displayName ?? 'Circle user'),
      circleId: user.circleId != null ? String(user.circleId) : null,
      email: user.email != null ? String(user.email) : null,
      isVerified: Boolean(user.isVerified),
      avatarUrl: user.avatarUrl != null ? String(user.avatarUrl) : null,
      bio: String(user.bio ?? ''),
      gender: normalizeUserGender(user.gender),
      profileBannerUrl: user.profileBannerUrl != null ? String(user.profileBannerUrl) : null,
      profileAccent: user.profileAccent != null ? String(user.profileAccent) : null,
      profileLocation: String(user.profileLocation ?? ''),
      profileLanguages: String(user.profileLanguages ?? ''),
      profileInterests: String(user.profileInterests ?? ''),
      profilePurpose: String(user.profilePurpose ?? ''),
      profileOccupation: String(user.profileOccupation ?? ''),
      profileRelationship: String(user.profileRelationship ?? ''),
      profileWebsite: String(user.profileWebsite ?? ''),
      profilePrivacy:
        user.profilePrivacy && typeof user.profilePrivacy === 'object' && !Array.isArray(user.profilePrivacy)
          ? (user.profilePrivacy as Record<string, string>)
          : {},
      preferredLanguage: String(user.preferredLanguage ?? 'en').slice(0, 12),
    },
    privacy: {
      whoCanMessage: toAudience(privacy.whoCanMessage),
      whoCanInvite: toAudience(privacy.whoCanInvite),
      profileVisibility: toAudience(privacy.profileVisibility),
      readReceipts: Boolean(privacy.readReceipts),
      blockedUsersCount: Number(privacy.blockedUsersCount ?? 0),
    },
    notifications: {
      messages: Boolean(notifications.messages),
      circleActivity: Boolean(notifications.circleActivity),
      voiceRoomReminders: Boolean(notifications.voiceRoomReminders),
      mentions: Boolean(notifications.mentions),
      emailNotifications: Boolean(notifications.emailNotifications),
    },
  };
}

export type UpdateAccountProfileBody = {
  displayName: string;
  bio: string;
  avatarUrl?: string | null;
  gender?: UserGender;
  age?: number | null;
  profileBannerUrl?: string | null;
  profileAccent?: string | null;
  profileLocation?: string;
  profileLanguages?: string;
  profileInterests?: string;
  profilePurpose?: string;
  profileOccupation?: string;
  profileRelationship?: string;
  profileWebsite?: string;
  profilePrivacy?: Record<string, string>;
};

export async function updateAccountProfile(
  userId: string,
  body: UpdateAccountProfileBody
): Promise<UpdateAccountProfileBody & { avatarUrl: string | null; gender: UserGender; age: number | null }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/profile`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'update_profile');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile HTTP ${res.status}`)
    );
  return {
    displayName: String(data.displayName ?? body.displayName),
    bio: String(data.bio ?? body.bio ?? ''),
    avatarUrl: data.avatarUrl != null ? String(data.avatarUrl) : null,
    gender: normalizeUserGender(data.gender ?? body.gender),
    age: data.age != null ? Number(data.age) : body.age ?? null,
    profileBannerUrl: data.profileBannerUrl != null ? String(data.profileBannerUrl) : body.profileBannerUrl ?? null,
    profileAccent: data.profileAccent != null ? String(data.profileAccent) : body.profileAccent ?? null,
    profileLocation: String(data.profileLocation ?? body.profileLocation ?? ''),
    profileLanguages: String(data.profileLanguages ?? body.profileLanguages ?? ''),
    profileInterests: String(data.profileInterests ?? body.profileInterests ?? ''),
    profilePurpose: String(data.profilePurpose ?? body.profilePurpose ?? ''),
    profileOccupation: String(data.profileOccupation ?? body.profileOccupation ?? ''),
    profileRelationship: String(data.profileRelationship ?? body.profileRelationship ?? ''),
    profileWebsite: String(data.profileWebsite ?? body.profileWebsite ?? ''),
    profilePrivacy:
      data.profilePrivacy && typeof data.profilePrivacy === 'object' && !Array.isArray(data.profilePrivacy)
        ? (data.profilePrivacy as Record<string, string>)
        : body.profilePrivacy ?? {},
  };
}

export async function fetchSavedDrops(userId: string): Promise<DropPost[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/saved-drops`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'saved_drops');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `saved HTTP ${res.status}`)
    );
  const rows = Array.isArray(data.items) ? data.items : [];
  return rows.map((row) => {
    const item = row as Record<string, unknown>;
    const payloadRaw = item.payload;
    const payload =
      payloadRaw && typeof payloadRaw === 'object' && !Array.isArray(payloadRaw)
        ? (payloadRaw as Record<string, unknown>)
        : {};
    const detectedTopicsRaw = item.detectedTopics;
    const detectedTopics = Array.isArray(detectedTopicsRaw)
      ? detectedTopicsRaw.map((v) => String(v))
      : [];
    const authorCircled = Boolean(item.authorCircledByMe ?? item.authorFollowedByMe);
    return {
      id: String(item.id ?? ''),
      authorUserId: String(item.authorUserId ?? ''),
      authorName: String(item.authorName ?? 'Circle user'),
      authorAvatarUrl: item.authorAvatarUrl != null ? String(item.authorAvatarUrl) : null,
      circleId: item.circleId != null ? String(item.circleId) : null,
      circleSlug: String(item.circleSlug ?? 'public'),
      circleTitle: String(item.circleTitle ?? 'Public Profile'),
      visibility: item.visibility === 'public' ? 'public' : 'circle',
      text: String(item.text ?? ''),
      originalText: String(item.originalText ?? item.text ?? ''),
      imageUrl: item.imageUrl != null ? String(item.imageUrl) : null,
      videoUrl: item.videoUrl != null ? String(item.videoUrl) : null,
      languageCode: String(item.languageCode ?? 'en'),
      createdAt: Number(item.createdAt ?? 0),
      likeCount: Number(item.likeCount ?? 0),
      replyCount: Number(item.replyCount ?? 0),
      redropCount: Number(item.redropCount ?? 0),
      likedByMe: Boolean(item.likedByMe),
      savedByMe: Boolean(item.savedByMe ?? true),
      authorFollowedByMe: authorCircled,
      authorCircledByMe: authorCircled,
      topic: String(item.topic ?? 'general'),
      postType: String(item.postType ?? 'text') as DropPost['postType'],
      payload,
      detectedTopics,
      reachState: String(item.reachState ?? 'normal'),
      viewCount: Number(item.viewCount ?? 0),
      aiRiskScore: Number(item.aiRiskScore ?? 0),
      videoDurationMs: item.videoDurationMs != null ? Number(item.videoDurationMs) : null,
      authorTotalViews: Number(item.authorTotalViews ?? 0),
      authorTotalLikes: Number(item.authorTotalLikes ?? 0),
      authorCirclesGained: Number(item.authorCirclesGained ?? 0),
      authorWeeklyGrowth: Number(item.authorWeeklyGrowth ?? 0),
    };
  });
}

export async function updatePrivacySettings(
  userId: string,
  body: AccountCenterSnapshot['privacy']
): Promise<AccountCenterSnapshot['privacy']> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/privacy`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'privacy');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `privacy HTTP ${res.status}`)
    );
  return {
    whoCanMessage: toAudience(data.whoCanMessage),
    whoCanInvite: toAudience(data.whoCanInvite),
    profileVisibility: toAudience(data.profileVisibility),
    readReceipts: Boolean(data.readReceipts),
    blockedUsersCount: Number(body.blockedUsersCount || 0),
  };
}

export async function updateNotificationSettings(
  userId: string,
  body: AccountCenterSnapshot['notifications']
): Promise<AccountCenterSnapshot['notifications']> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/notifications`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = await readJsonObjectSafe(res, 'notifications');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `notify HTTP ${res.status}`)
    );
  return {
    messages: Boolean(data.messages),
    circleActivity: Boolean(data.circleActivity),
    voiceRoomReminders: Boolean(data.voiceRoomReminders),
    mentions: Boolean(data.mentions),
    emailNotifications: Boolean(data.emailNotifications),
  };
}

export async function updateAccountEmail(userId: string, email: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/email`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ email }),
  });
  const data = await readJsonObjectSafe(res, 'change_email');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `email HTTP ${res.status}`)
    );
}

export async function updateAccountPassword(
  userId: string,
  currentPassword: string,
  nextPassword: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/password`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ currentPassword, nextPassword }),
  });
  const data = await readJsonObjectSafe(res, 'change_password');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `password HTTP ${res.status}`)
    );
}

export async function fetchActiveSessions(
  userId: string
): Promise<Array<{ id: string; createdAt: number; expiresAt: number }>> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/sessions`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'sessions');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `sessions HTTP ${res.status}`)
    );
  const rows = Array.isArray(data.sessions) ? data.sessions : [];
  return rows.map((row) => {
    const item = row as Record<string, unknown>;
    return {
      id: String(item.id ?? ''),
      createdAt: Number(item.createdAt ?? 0),
      expiresAt: Number(item.expiresAt ?? 0),
    };
  });
}

export async function logoutAllDevices(userId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/logout-all`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'logout_all');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `logout-all HTTP ${res.status}`)
    );
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center/sessions/${encodeURIComponent(sessionId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'revoke_session');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `revoke-session HTTP ${res.status}`)
    );
}

export async function createQrLoginChallenge(userId: string): Promise<{ challengeId: string; expiresAt: number }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/qr-login/create`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'qr_login_create');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `qr-login-create HTTP ${res.status}`)
    );
  return {
    challengeId: String(data.challengeId ?? ''),
    expiresAt: Number(data.expiresAt ?? 0),
  };
}

export async function deleteAccountApi(userId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/auth/account-center`, {
    method: 'DELETE',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ confirm: 'DELETE' }),
  });
  const data = await readJsonObjectSafe(res, 'delete_account');
  if (!res.ok)
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `delete HTTP ${res.status}`)
    );
}
