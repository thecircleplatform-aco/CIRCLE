import { Platform } from 'react-native';

export type PresignPayload = {
  uploadUrl: string;
  publicUrl: string;
  proxyUploadUrl?: string;
};

/**
 * Web: POST bytes to Circle proxy (same CORS policy as API). Native: presigned PUT to R2.
 */
export async function uploadBytesAfterPresign(
  presign: PresignPayload,
  contentType: string,
  body: ArrayBuffer | Blob
): Promise<{ publicUrl: string }> {
  const proxyUrl = presign.proxyUploadUrl?.trim();
  const useProxy = Platform.OS === 'web' && Boolean(proxyUrl);

  if (useProxy && proxyUrl) {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body,
    });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(t || `proxy upload HTTP ${res.status}`);
    }
    const data = (await res.json()) as { publicUrl?: string };
    if (!data.publicUrl) {
      throw new Error('Bad proxy upload response');
    }
    return { publicUrl: data.publicUrl };
  }

  const put = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body,
  });
  if (!put.ok) {
    throw new Error(`R2 PUT failed: ${put.status}`);
  }
  return { publicUrl: presign.publicUrl };
}
