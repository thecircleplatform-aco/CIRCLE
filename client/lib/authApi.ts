import { circleApiBaseUrl } from './voiceSend';

async function readJsonObject(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error('invalid_server_response');
  }
}

async function authFetch(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    if (/failed to fetch|network request failed|load failed|networkerror/i.test(m)) {
      throw new Error('network_unreachable');
    }
    throw e instanceof Error ? e : new Error(m);
  }
}

export type RegisterBody = {
  displayName: string;
  email: string;
  password: string;
  gender?: 'male' | 'female' | 'other';
  mobileFingerprint?: string;
};

export type AuthSuccess = {
  ok: true;
  accessToken: string;
  refreshToken: string;
  userId: string;
  circleId: string;
  displayName: string;
  email: string;
  chatId: string;
  isVerified: boolean;
  accountStatus?: 'legacy_guest' | 'pending_completion' | 'active';
  requiresCompletion?: boolean;
  needsOnboarding?: boolean;
  avatarUrl?: string | null;
  gender?: 'male' | 'female' | 'other';
};

export async function registerAccount(body: RegisterBody): Promise<AuthSuccess> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `register HTTP ${res.status}`);
  }
  if (
    !data.accessToken ||
    !data.refreshToken ||
    !data.userId ||
    !data.circleId ||
    !data.chatId
  ) {
    throw new Error('Bad register response');
  }
  return {
    ok: true,
    accessToken: String(data.accessToken),
    refreshToken: String(data.refreshToken),
    userId: String(data.userId),
    circleId: String(data.circleId),
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    chatId: String(data.chatId),
    isVerified: Boolean(data.isVerified),
    accountStatus:
      typeof data.accountStatus === 'string'
        ? (data.accountStatus as AuthSuccess['accountStatus'])
        : 'active',
    requiresCompletion: Boolean(data.requiresCompletion),
    needsOnboarding: Boolean(data.needsOnboarding),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    gender:
      data.gender === 'male' || data.gender === 'female' || data.gender === 'other'
        ? data.gender
        : 'other',
  };
}

export async function loginAccount(body: {
  emailOrCircleId: string;
  password: string;
}): Promise<AuthSuccess> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `login HTTP ${res.status}`);
  }
  if (!data.accessToken || !data.refreshToken || !data.userId || !data.chatId) {
    throw new Error('Bad login response');
  }
  return {
    ok: true,
    accessToken: String(data.accessToken),
    refreshToken: String(data.refreshToken),
    userId: String(data.userId),
    circleId: String(data.circleId ?? ''),
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    chatId: String(data.chatId),
    isVerified: Boolean(data.isVerified),
    accountStatus:
      typeof data.accountStatus === 'string'
        ? (data.accountStatus as AuthSuccess['accountStatus'])
        : 'active',
    requiresCompletion: Boolean(data.requiresCompletion),
    needsOnboarding: Boolean(data.needsOnboarding),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    gender:
      data.gender === 'male' || data.gender === 'female' || data.gender === 'other'
        ? data.gender
        : 'other',
  };
}

export async function refreshSession(refreshToken: string): Promise<AuthSuccess> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `refresh HTTP ${res.status}`);
  }
  if (!data.accessToken || !data.refreshToken || !data.userId || !data.chatId) {
    throw new Error('Bad refresh response');
  }
  return {
    ok: true,
    accessToken: String(data.accessToken),
    refreshToken: String(data.refreshToken),
    userId: String(data.userId),
    circleId: String(data.circleId ?? ''),
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    chatId: String(data.chatId),
    isVerified: Boolean(data.isVerified),
    accountStatus:
      typeof data.accountStatus === 'string'
        ? (data.accountStatus as AuthSuccess['accountStatus'])
        : 'active',
    requiresCompletion: Boolean(data.requiresCompletion),
    needsOnboarding: Boolean(data.needsOnboarding),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
    gender:
      data.gender === 'male' || data.gender === 'female' || data.gender === 'other'
        ? data.gender
        : 'other',
  };
}

export async function completeLegacyAccount(
  accessToken: string,
  body: { displayName: string; email: string; password: string }
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/complete-legacy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `complete legacy HTTP ${res.status}`);
  }
}

export async function completeOnboarding(accessToken: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/complete-onboarding`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: '{}',
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `complete onboarding HTTP ${res.status}`);
  }
}

export async function resendVerificationEmail(accessToken: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const data = (await readJsonObject(res)) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `resend HTTP ${res.status}`);
  }
}

export async function updateProfile(
  accessToken: string,
  body: { displayName?: string; avatarUrl?: string | null }
): Promise<{ displayName: string; avatarUrl: string | null }> {
  const api = circleApiBaseUrl();
  const res = await authFetch(`${api}/api/auth/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `profile HTTP ${res.status}`);
  }
  return {
    displayName: String(data.displayName ?? ''),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
  };
}
