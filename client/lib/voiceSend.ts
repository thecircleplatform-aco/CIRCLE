import {
  readAsStringAsync,
  EncodingType,
  uploadAsync,
  FileSystemUploadType,
} from 'expo-file-system/legacy';

import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { uploadBytesAfterPresign } from './r2Upload';

export type VoiceCapturePayload =
  | { mimeType: string; durationMs: number; fileUri: string }
  | { mimeType: string; durationMs: number; blob: Blob };

export {
  circleApiBaseUrl,
  circleApiUrlLooksLocalDev,
  localCircleApiFallbackCandidates,
} from './circleApiEnv';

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
  const ext = extForVoiceMime(payload.mimeType);
  const contentType = normalizeAudioContentType(payload.mimeType);
  const primary = circleApiBaseUrl();
  const candidates = [primary, ...localCircleApiFallbackCandidates(primary)];
  let data:
    | {
        ok?: boolean;
        uploadUrl?: string;
        publicUrl?: string;
        proxyUploadUrl?: string;
      }
    | null = null;
  let lastNetworkErr: unknown = null;
  for (const api of candidates) {
    try {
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
      data = (await meta.json()) as {
        ok?: boolean;
        uploadUrl?: string;
        publicUrl?: string;
        proxyUploadUrl?: string;
      };
      break;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/failed to fetch|network request failed|load failed|networkerror/i.test(msg)) {
        lastNetworkErr = e;
        continue;
      }
      throw e;
    }
  }
  if (!data) {
    if (lastNetworkErr instanceof Error) throw lastNetworkErr;
    throw new Error('network_unreachable');
  }
  if (!data.uploadUrl || !data.publicUrl) {
    throw new Error('Bad presign response');
  }

  const presignPayload = {
    uploadUrl: data.uploadUrl,
    publicUrl: data.publicUrl,
    proxyUploadUrl: data.proxyUploadUrl,
  };

  if ('fileUri' in payload) {
    const fileUri = payload.fileUri?.trim();
    if (!fileUri) {
      throw new Error('Missing fileUri');
    }
    // Prefer Circle proxy POST (same as images) — direct PUT to *.r2.cloudflarestorage.com is flaky on
    // some carriers/devices. If local fetch fails (e.g. odd content:// stacks), fall back to PUT.
    if (data.proxyUploadUrl?.trim()) {
      try {
        const body = await (await fetch(fileUri)).arrayBuffer();
        return uploadBytesAfterPresign(presignPayload, contentType, body);
      } catch {
        /* fall through */
      }
    }
    const out = await uploadAsync(data.uploadUrl, fileUri, {
      httpMethod: 'PUT',
      headers: { 'Content-Type': contentType },
      uploadType: FileSystemUploadType.BINARY_CONTENT,
    });
    if (out.status < 200 || out.status >= 300) {
      throw new Error(`R2 PUT HTTP ${out.status}`);
    }
    return { publicUrl: data.publicUrl };
  }

  return uploadBytesAfterPresign(presignPayload, contentType, payload.blob);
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
