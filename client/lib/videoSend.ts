import * as ImagePicker from 'expo-image-picker';

import { uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './voiceSend';

export type PickedVideo = {
  uri: string;
  width: number;
  height: number;
  durationMs: number;
  mimeType: string;
  ext: string;
};

function extFromMime(mime: string): string {
  const m = (mime || '').toLowerCase();
  if (m.includes('quicktime') || m.endsWith('/mov')) return 'mov';
  if (m.includes('webm')) return 'webm';
  if (m.includes('3gpp')) return '3gp';
  return 'mp4';
}

async function presignVideoPut(contentType: string, ext: string, body: ArrayBuffer) {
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
  return uploadBytesAfterPresign(
    {
      uploadUrl: data.uploadUrl,
      publicUrl: data.publicUrl,
      proxyUploadUrl: data.proxyUploadUrl,
    },
    contentType,
    body
  );
}

/** Opens library for a single video; returns null if cancelled or permission denied. */
export async function pickVideoFromLibrary(): Promise<PickedVideo | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Videos,
  });
  if (result.canceled || !result.assets[0]) {
    return null;
  }
  const asset = result.assets[0];
  const mimeType =
    typeof asset.mimeType === 'string' && asset.mimeType.length > 0
      ? asset.mimeType.split(';')[0].trim()
      : 'video/mp4';
  const ext = extFromMime(mimeType);
  return {
    uri: asset.uri,
    width: asset.width ?? 1280,
    height: asset.height ?? 720,
    durationMs:
      typeof asset.duration === 'number' && Number.isFinite(asset.duration)
        ? Math.max(0, Math.round(asset.duration))
        : 0,
    mimeType,
    ext,
  };
}

export async function uploadPickedVideo(picked: PickedVideo): Promise<{
  publicUrl: string;
  contentType: string;
}> {
  const buf = await (await fetch(picked.uri)).arrayBuffer();
  const { publicUrl } = await presignVideoPut(picked.mimeType, picked.ext, buf);
  return { publicUrl, contentType: picked.mimeType };
}
