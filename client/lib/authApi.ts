import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';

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

function shouldRetryAcrossBases(msg: string): boolean {
  return msg === 'network_unreachable' || msg === 'invalid_server_response';
}

/** Production Fly may lag behind dev routes (QR login, etc.) — try local API next. */
function shouldRetryHttpStatus(status: number): boolean {
  return status === 404 || status === 501 || status === 502 || status === 503;
}

async function authFetchWithBaseFallback(path: string, init: RequestInit): Promise<Response> {
  const primary = circleApiBaseUrl().replace(/\/+$/, '');
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  const seen = new Set<string>();
  let last: Response | null = null;

  for (const base of bases) {
    const normalized = base.replace(/\/+$/, '');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    try {
      const res = await authFetch(`${normalized}${path}`, init);
      if (res.ok) return res;
      last = res;
      if (!shouldRetryHttpStatus(res.status)) return res;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!shouldRetryAcrossBases(msg)) throw e;
    }
  }

  if (last) return last;
  throw new Error('network_unreachable');
}

export type RegisterBody = {
  displayName: string;
  email: string;
  password: string;
  gender?: 'male' | 'female' | 'other';
  country?: string;
  age?: number;
  mobileFingerprint?: string;
};

export type AccountPendingDeletion = {
  pendingDeletion: true;
  userId: string;
  circleId: string;
  displayName: string;
  email: string | null;
  deletedAt: number;
  restoreUntil: number;
};

export type LoginResult = AuthSuccess | AccountPendingDeletion;

export function isAccountPendingDeletion(r: LoginResult): r is AccountPendingDeletion {
  return (r as AccountPendingDeletion).pendingDeletion === true;
}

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
  /** Saved country display name (or ISO2), from server when available. */
  country?: string | null;
};

export async function registerAccount(body: RegisterBody): Promise<AuthSuccess> {
  const res = await authFetchWithBaseFallback('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `register HTTP ${res.status}`)
    );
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
    country: data.country != null && String(data.country).trim() ? String(data.country).trim() : null,
  };
}

function authSuccessFromData(data: Record<string, unknown>): AuthSuccess {
  if (!data.accessToken || !data.refreshToken || !data.userId || !data.chatId) {
    throw new Error('Bad qr login response');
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
    country: data.country != null && String(data.country).trim() ? String(data.country).trim() : null,
  };
}

export async function requestDesktopQrLoginPairing(): Promise<{ challengeId: string; expiresAt: number }> {
  const res = await authFetchWithBaseFallback('/api/auth/qr-login/desktop/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    if (res.status === 404) throw new Error('not_found');
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `qr-desktop-request HTTP ${res.status}`)
    );
  }
  return {
    challengeId: String(data.challengeId ?? ''),
    expiresAt: Number(data.expiresAt ?? 0),
  };
}

export type DesktopQrPollResult =
  | { pending: true; expiresAt: number }
  | ({ pending: false } & AuthSuccess);

export async function pollDesktopQrLoginPairing(challengeId: string): Promise<DesktopQrPollResult> {
  const res = await authFetchWithBaseFallback('/api/auth/qr-login/desktop/poll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `qr-desktop-poll HTTP ${res.status}`)
    );
  }
  if (data.pending === true) {
    return { pending: true, expiresAt: Number(data.expiresAt ?? 0) };
  }
  return { pending: false, ...authSuccessFromData(data) };
}

export async function approveDesktopQrLoginPairing(
  userId: string,
  challengeId: string
): Promise<{ challengeId: string; expiresAt: number }> {
  const res = await authFetchWithBaseFallback('/api/auth/qr-login/desktop/approve', {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ challengeId }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `qr-desktop-approve HTTP ${res.status}`)
    );
  }
  return {
    challengeId: String(data.challengeId ?? challengeId),
    expiresAt: Number(data.expiresAt ?? 0),
  };
}

export async function redeemQrLogin(challengeId: string): Promise<AuthSuccess> {
  const res = await authFetchWithBaseFallback('/api/auth/qr-login/redeem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ challengeId }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `qr-redeem HTTP ${res.status}`)
    );
  }
  return authSuccessFromData(data);
}

export async function loginAccount(body: {
  emailOrCircleId: string;
  password: string;
}): Promise<LoginResult> {
  const res = await authFetchWithBaseFallback('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `login HTTP ${res.status}`)
    );
  }
  if (data.pendingDeletion) {
    return {
      pendingDeletion: true,
      userId: String(data.userId ?? ''),
      circleId: String(data.circleId ?? ''),
      displayName: String(data.displayName ?? ''),
      email: data.email != null && String(data.email).trim() ? String(data.email) : null,
      deletedAt: Number(data.deletedAt ?? 0),
      restoreUntil: Number(data.restoreUntil ?? 0),
    };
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
    country: data.country != null && String(data.country).trim() ? String(data.country).trim() : null,
  };
}

export async function restoreDeletedAccount(body: {
  emailOrCircleId: string;
  password: string;
}): Promise<AuthSuccess> {
  const res = await authFetchWithBaseFallback('/api/auth/restore-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `restore HTTP ${res.status}`)
    );
  }
  if (!data.accessToken || !data.refreshToken || !data.userId || !data.chatId) {
    throw new Error('Bad restore response');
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
    country: data.country != null && String(data.country).trim() ? String(data.country).trim() : null,
  };
}

export async function refreshSession(refreshToken: string): Promise<AuthSuccess> {
  const res = await authFetchWithBaseFallback('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `refresh HTTP ${res.status}`)
    );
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
    country: data.country != null && String(data.country).trim() ? String(data.country).trim() : null,
  };
}

export async function completeLegacyAccount(
  accessToken: string,
  body: { displayName: string; email: string; password: string }
): Promise<void> {
  const res = await authFetchWithBaseFallback('/api/auth/complete-legacy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `complete legacy HTTP ${res.status}`
      )
    );
  }
}

export async function completeOnboarding(accessToken: string): Promise<void> {
  const res = await authFetchWithBaseFallback('/api/auth/complete-onboarding', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: '{}',
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `complete onboarding HTTP ${res.status}`
      )
    );
  }
}

export async function resendVerificationEmail(accessToken: string): Promise<void> {
  const res = await authFetchWithBaseFallback('/api/auth/resend-verification', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const data = (await readJsonObject(res)) as { error?: string };
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `resend HTTP ${res.status}`));
  }
}

export async function updateProfile(
  accessToken: string,
  body: { displayName?: string; avatarUrl?: string | null }
): Promise<{ displayName: string; avatarUrl: string | null }> {
  const res = await authFetchWithBaseFallback('/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `profile HTTP ${res.status}`)
    );
  }
  return {
    displayName: String(data.displayName ?? ''),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : null,
  };
}

export async function requestPasswordReset(email: string): Promise<{ ok: true; sent: boolean }> {
  const res = await authFetchWithBaseFallback('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `forgot password HTTP ${res.status}`)
    );
  }
  return { ok: true, sent: Boolean(data.sent) };
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await authFetchWithBaseFallback('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  const data = await readJsonObject(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `reset password HTTP ${res.status}`)
    );
  }
}
