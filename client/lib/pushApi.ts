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
