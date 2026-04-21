import * as ImagePicker from 'expo-image-picker';
import { uploadAsync, FileSystemUploadType } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import type { PresignPayload } from './r2Upload';
import { uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './circleApiEnv';

/** Gallery clips longer than this cannot be selected where the platform supports `videoMaxDuration` (seconds). */
export const VIDEO_PICK_MAX_DURATION_SEC = 60;

export type PickedVideo = {
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  mimeType: string;
  ext: string;
};

export type PickVideoResult =
  | { ok: true; video: PickedVideo }
  | { ok: false; reason: 'permission' | 'cancel' };

export function videoExtFromMime(mime: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('quicktime') || m.endsWith('/mov')) return 'mov';
  if (m.includes('webm')) return 'webm';
  if (m.includes('3gpp')) return '3gp';
  return 'mp4';
}

function isNativeStreamingUri(uri: string): boolean {
  const u = uri.toLowerCase();
  return (
    u.startsWith('file://') ||
    u.startsWith('content://') ||
    u.startsWith('ph://') ||
    u.startsWith('assets-library://') ||
    u.startsWith('asset://')
  );
}

async function presignVideoSlot(contentType: string, ext: string): Promise<PresignPayload> {
  const api = circleApiBaseUrl();
  const meta = await fetch(`${api}/api/r2/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'video', ext, contentType }),
  });
  if (meta.status === 503) {
    throw new Error('R2_NOT_CONFIGURED');
  }
  if (!meta.ok) {
    const t = await meta.text();
    throw new Error(t || `presign HTTP ${meta.status}`);
  }
  const data = (await meta.json()) as {
    uploadUrl?: string;
    publicUrl?: string;
    proxyUploadUrl?: string;
  };
  if (!data.uploadUrl || !data.publicUrl) {
    throw new Error('Bad presign response');
  }
  return {
    uploadUrl: data.uploadUrl,
    publicUrl: data.publicUrl,
    proxyUploadUrl: data.proxyUploadUrl,
  };
}

/**
 * Opens library for a single video (max {@link VIDEO_PICK_MAX_DURATION_SEC} where supported).
 * Use `reason` to show permission UI vs silent cancel.
 */
export async function pickVideoFromLibrary(): Promise<PickVideoResult> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return { ok: false, reason: 'permission' };
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
    /** iOS: opens trimmer for clips; Android crop UX for video is inconsistent, so skip there. */
    allowsEditing: Platform.OS === 'ios',
    videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
    quality: 1,
  });
  if (result.canceled || !result.assets[0]) {
    return { ok: false, reason: 'cancel' };
  }
  const asset = result.assets[0];
  const mimeType =
    typeof asset.mimeType === 'string' && asset.mimeType.length > 0
      ? asset.mimeType.split(';')[0].trim()
      : 'video/mp4';
  const ext = videoExtFromMime(mimeType);
  return {
    ok: true,
    video: {
      uri: asset.uri,
      width: asset.width ?? 1280,
      height: asset.height ?? 720,
      durationMs:
        typeof asset.duration === 'number' && Number.isFinite(asset.duration)
          ? Math.max(0, Math.round(asset.duration))
          : 0,
      mimeType,
      ext,
    },
  };
}

/**
 * Uploads a gallery video to R2. Native uses a disk → wire upload (no giant `arrayBuffer()`), which
 * keeps large clips stable. Web uses the Circle proxy POST when available (CORS-safe).
 */
export async function uploadPickedVideo(picked: PickedVideo): Promise<{
  publicUrl: string;
  contentType: string;
}> {
  const presign = await presignVideoSlot(picked.mimeType, picked.ext);
  const proxyUrl = presign.proxyUploadUrl?.trim();
  const useProxyPost = Platform.OS === 'web' && Boolean(proxyUrl);

  if (useProxyPost && proxyUrl) {
    const body = await (await fetch(picked.uri)).arrayBuffer();
    const { publicUrl } = await uploadBytesAfterPresign(
      {
        uploadUrl: presign.uploadUrl,
        publicUrl: presign.publicUrl,
        proxyUploadUrl: presign.proxyUploadUrl,
      },
      picked.mimeType,
      body
    );
    return { publicUrl, contentType: picked.mimeType };
  }

  if (Platform.OS !== 'web' && isNativeStreamingUri(picked.uri)) {
    const out = await uploadAsync(presign.uploadUrl, picked.uri, {
      httpMethod: 'PUT',
      headers: { 'Content-Type': picked.mimeType },
      uploadType: FileSystemUploadType.BINARY_CONTENT,
    });
    if (out.status < 200 || out.status >= 300) {
      throw new Error(`Video upload failed (HTTP ${out.status})`);
    }
    return { publicUrl: presign.publicUrl, contentType: picked.mimeType };
  }

  const body = await (await fetch(picked.uri)).arrayBuffer();
  const { publicUrl } = await uploadBytesAfterPresign(presign, picked.mimeType, body);
  return { publicUrl, contentType: picked.mimeType };
}
