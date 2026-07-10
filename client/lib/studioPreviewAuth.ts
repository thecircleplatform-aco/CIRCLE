import { setAuthSession } from '../hooks/useAuthStore';
import { circleApiBaseUrl } from './circleApiEnv';
import {
  loadStoredAuth,
  saveAuthBundle,
  setMemoryAccessToken,
} from './circleSession';
import { isStudioPreview } from './studioPreviewRuntime';

const DEMO_EMAIL = 'demo@circle.local';
const DEMO_PASSWORD = 'studio-demo';

/** Auto-sign-in sandbox demo user inside the bundled Studio preview app. */
export async function ensureStudioPreviewAuth(): Promise<boolean> {
  if (!isStudioPreview()) return false;
  const stored = await loadStoredAuth();
  if (stored.accessToken && stored.userId) return true;

  try {
    const res = await fetch(`${circleApiBaseUrl()}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailOrCircleId: DEMO_EMAIL, password: DEMO_PASSWORD }),
    });
    const data = await res.json();
    if (!res.ok || !data?.accessToken || !data?.userId) return false;

    await saveAuthBundle({
      userId: data.userId,
      displayName: data.displayName || 'Studio Demo User',
      chatId: data.chatId || 'circle-main',
      accessToken: data.accessToken,
      refreshToken: data.refreshToken || '',
      circleId: data.circleId ?? null,
      email: data.email ?? DEMO_EMAIL,
      isVerified: Boolean(data.isVerified),
      requiresCompletion: Boolean(data.requiresCompletion),
      needsOnboarding: Boolean(data.needsOnboarding),
      avatarUrl: data.avatarUrl ?? null,
      gender: data.gender,
      country: data.country ?? null,
    });
    setMemoryAccessToken(data.accessToken);
    setAuthSession({
      userId: data.userId,
      displayName: data.displayName || 'Studio Demo User',
      chatId: data.chatId || 'circle-main',
      circleId: data.circleId,
      email: data.email,
      isVerified: data.isVerified,
      accessToken: data.accessToken,
      requiresCompletion: data.requiresCompletion,
      needsOnboarding: data.needsOnboarding,
      avatarUrl: data.avatarUrl,
      gender: data.gender,
      country: data.country,
    });
    return true;
  } catch {
    return false;
  }
}
