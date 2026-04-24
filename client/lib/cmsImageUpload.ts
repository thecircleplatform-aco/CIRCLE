import { Platform } from 'react-native';

import { circleApiBaseUrl } from './circleApiEnv';
import { uploadBytesAfterPresign, type PresignPayload } from './r2Upload';

function extForImageFile(file: File): string {
  const name = String(file.name || '');
  const fromName = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (fromName) {
    const e = fromName[1];
    if (e === 'jpeg' || e === 'jpg') return 'jpg';
    if (e === 'png' || e === 'gif' || e === 'webp' || e === 'svg') return e;
  }
  const t = (file.type || '').toLowerCase();
  if (t.includes('png')) return 'png';
  if (t.includes('gif')) return 'gif';
  if (t.includes('webp')) return 'webp';
  if (t.includes('svg')) return 'svg';
  return 'jpg';
}

function contentTypeForImageFile(file: File): string {
  const t = (file.type || '').trim().toLowerCase();
  if (t.startsWith('image/')) return t.split(';')[0].trim();
  return 'image/jpeg';
}

/**
 * Picks a local image file in the browser (Expo web admin). Resolves `null` if cancelled or not on web.
 */
export function pickWebImageFile(): Promise<File | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const el = document.createElement('input');
    el.type = 'file';
    el.accept = 'image/*';
    const finish = (file: File | null) => {
      el.remove();
      resolve(file);
    };
    el.addEventListener('change', () => {
      const f = el.files && el.files[0] ? el.files[0] : null;
      finish(f);
    });
    el.addEventListener('error', () => finish(null), { once: true });
    el.click();
  });
}

/**
 * Uploads a browser `File` to R2 via the same presign + proxy path as chat images. Returns the public HTTPS URL.
 */
export async function uploadWebImageFileToR2(file: File): Promise<string> {
  const contentType = contentTypeForImageFile(file);
  if (!contentType.startsWith('image/')) {
    throw new Error('Please choose an image file');
  }
  const ext = extForImageFile(file);
  const body = await file.arrayBuffer();
  const api = circleApiBaseUrl();
  const meta = await fetch(`${api}/api/r2/presign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'image', ext, contentType }),
  });
  if (meta.status === 503) {
    let detail = 'R2 is not configured on the API server (set R2_* env and restart).';
    try {
      const j = (await meta.json()) as { error?: string };
      if (j?.error) detail = `${detail} (${j.error})`;
    } catch {
      /* use default */
    }
    throw new Error(detail);
  }
  if (!meta.ok) {
    const t = await meta.text();
    let msg = t || `presign HTTP ${meta.status}`;
    try {
      const j = JSON.parse(t) as { error?: string };
      if (j?.error) msg = j.error;
    } catch {
      /* keep */
    }
    throw new Error(msg);
  }
  const data = (await meta.json()) as {
    uploadUrl?: string;
    publicUrl?: string;
    proxyUploadUrl?: string;
  };
  if (!data.uploadUrl || !data.publicUrl) {
    throw new Error('Bad presign response');
  }
  const presign: PresignPayload = {
    uploadUrl: data.uploadUrl,
    publicUrl: data.publicUrl,
    proxyUploadUrl: data.proxyUploadUrl,
  };
  const { publicUrl } = await uploadBytesAfterPresign(presign, contentType, body);
  return publicUrl;
}
