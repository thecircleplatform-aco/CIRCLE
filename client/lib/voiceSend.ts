import {
  readAsStringAsync,
  EncodingType,
  uploadAsync,
  FileSystemUploadType,
} from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { circleApiBaseUrl } from './circleApiEnv';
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
  // Circle’s proxy only accepts POST (see server); native `uploadAsync` uses presigned PUT to R2
  // (no browser CORS). Preferring the proxy here sent PUT to a POST route and broke voice uploads.
  const useNativeDiskPut =
    Platform.OS !== 'web' && 'fileUri' in payload && Boolean(data.uploadUrl?.trim());
  const uploadTarget = useNativeDiskPut
    ? data.uploadUrl
    : (data.proxyUploadUrl?.trim() || data.uploadUrl);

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
