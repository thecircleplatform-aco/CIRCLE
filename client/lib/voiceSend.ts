import Constants from 'expo-constants';
import {
  readAsStringAsync,
  EncodingType,
  uploadAsync,
  FileSystemUploadType,
} from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { uploadBytesAfterPresign } from './r2Upload';

export type VoiceCapturePayload =
  | { mimeType: string; durationMs: number; fileUri: string }
  | { mimeType: string; durationMs: number; blob: Blob };

const DEFAULT_API = 'http://localhost:3004';

/** Metro / Expo Go exposes the dev machine host (LAN IP). Physical devices cannot use localhost:3004. */
function devPackagerHostname(): string | null {
  const raw =
    Constants.expoConfig?.hostUri ??
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const host = raw.split(':')[0]?.trim();
  if (!host) return null;
  return host;
}

/**
 * Base URL for REST + Socket.IO. Override with EXPO_PUBLIC_CIRCLE_API_URL when needed.
 * Also reads `expo.extra.circleApiBaseUrl` from app.config.js so the app still targets the
 * right server if Metro inlined stale env vars or the dev server was started from the wrong cwd.
 */
export function circleApiBaseUrl() {
  const fromExtra = Constants.expoConfig?.extra?.circleApiBaseUrl;
  if (typeof fromExtra === 'string' && fromExtra.trim()) {
    return fromExtra.trim();
  }

  const fromEnv =
    process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim() ||
    process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
  if (fromEnv) return fromEnv;

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:3004`;
    }
    // Physical device + USB tunnel: bundler host is 127.0.0.1 — use adb reverse tcp:3004 tcp:3004.
    if (
      Platform.OS === 'android' &&
      host &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return 'http://127.0.0.1:3004';
    }
    // Android emulator: localhost inside the VM is the emulator, not the host.
    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:3004';
    }
  }

  return DEFAULT_API;
}

/**
 * Local/dev fallback hosts to try when EXPO_PUBLIC_CIRCLE_API_URL points to a non-local backend
 * that does not expose the latest dev-only endpoints yet.
 */
export function localCircleApiFallbackCandidates(currentBase?: string): string[] {
  const out = new Set<string>();
  const current = String(currentBase || '').trim();

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      out.add(`http://${host}:3004`);
    }
  }

  out.add('http://localhost:3004');
  out.add('http://127.0.0.1:3004');
  if (Platform.OS === 'android') out.add('http://10.0.2.2:3004');

  if (current) out.delete(current);
  return [...out];
}

export function extForVoiceMime(mime: string) {
  const m = mime.toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('m4a') || m.includes('mp4')) return 'm4a';
  return 'm4a';
}

export function normalizeAudioContentType(mime: string) {
  return mime.split(';')[0].trim() || 'application/octet-stream';
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const r = reader.result;
      if (typeof r !== 'string') {
        reject(new Error('encode failed'));
        return;
      }
      const comma = r.indexOf(',');
      resolve(comma >= 0 ? r.slice(comma + 1) : r);
    };
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Presigned PUT via Circle server → Cloudflare R2 (S3-compatible).
 * Configure R2 on the server only (never ship R2 secrets in the app).
 */
export async function uploadVoiceToR2(
  payload: VoiceCapturePayload
): Promise<{ publicUrl: string }> {
  const api = circleApiBaseUrl();
  const ext = extForVoiceMime(payload.mimeType);
  const contentType = normalizeAudioContentType(payload.mimeType);

  const meta = await fetch(`${api}/api/r2/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'voice', ext, contentType }),
  });

  if (meta.status === 503) {
    throw new Error('R2_NOT_CONFIGURED');
  }
  if (!meta.ok) {
    const t = await meta.text();
    throw new Error(t || `presign HTTP ${meta.status}`);
  }

  const data = (await meta.json()) as {
    ok?: boolean;
    uploadUrl?: string;
    publicUrl?: string;
    proxyUploadUrl?: string;
  };
  if (!data.uploadUrl || !data.publicUrl) {
    throw new Error('Bad presign response');
  }
  const uploadTarget = data.proxyUploadUrl || data.uploadUrl;

  if ('fileUri' in payload) {
    const fileUri = payload.fileUri?.trim();
    if (!fileUri) {
      throw new Error('Missing fileUri');
    }
    const out = await uploadAsync(uploadTarget, fileUri, {
      httpMethod: 'PUT',
      headers: { 'Content-Type': contentType },
      uploadType: FileSystemUploadType.BINARY_CONTENT,
    });
    if (out.status < 200 || out.status >= 300) {
      throw new Error(`R2 PUT HTTP ${out.status}`);
    }
    return { publicUrl: data.publicUrl };
  }

  return uploadBytesAfterPresign(
    {
      uploadUrl: data.uploadUrl,
      publicUrl: data.publicUrl,
      proxyUploadUrl: data.proxyUploadUrl,
    },
    contentType,
    payload.blob
  );
}

export async function captureToBase64Fallback(
  payload: VoiceCapturePayload
): Promise<string> {
  if ('fileUri' in payload) {
    return readAsStringAsync(payload.fileUri, {
      encoding: EncodingType.Base64,
    });
  }
  return blobToBase64(payload.blob);
}
