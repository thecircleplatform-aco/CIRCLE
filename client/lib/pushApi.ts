import { circleApiBaseUrl } from './circleApiEnv';

export async function registerExpoPushToken(accessToken: string, expoPushToken: string, platform: string) {
  const res = await fetch(`${circleApiBaseUrl()}/api/push/expo-token`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expoPushToken, platform }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(t || `push register failed (${res.status})`);
  }
}

export async function unregisterExpoPushToken(accessToken: string, expoPushToken: string) {
  const res = await fetch(`${circleApiBaseUrl()}/api/push/expo-token`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expoPushToken }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    throw new Error(t || `push unregister failed (${res.status})`);
  }
}

export type PushDebugMine = {
  count: number;
  tokens: Array<{
    tokenSuffix: string;
    platform: string | null;
    updatedAt: number;
  }>;
};

export async function fetchMyPushDebug(accessToken: string): Promise<PushDebugMine> {
  const res = await fetch(`${circleApiBaseUrl()}/api/push/debug/mine`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = (await res.json().catch(() => ({}))) as {
    count?: unknown;
    tokens?: unknown;
  };
  if (!res.ok) {
    throw new Error(`push debug failed (${res.status})`);
  }
  return {
    count: Math.max(0, Math.floor(Number(data.count ?? 0))),
    tokens: Array.isArray(data.tokens)
      ? data.tokens.map((t) => {
          const r = (t || {}) as Record<string, unknown>;
          return {
            tokenSuffix: String(r.tokenSuffix ?? ''),
            platform: r.platform != null ? String(r.platform) : null,
            updatedAt: Number(r.updatedAt ?? 0),
          };
        })
      : [],
  };
}
