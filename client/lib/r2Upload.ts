import { circleApiBaseUrl } from './circleApiEnv';

export type PresignPayload = {
  uploadUrl: string;
  publicUrl: string;
  proxyUploadUrl?: string;
};

/**
 * Presign builds `proxyUploadUrl` with `PUBLIC_API_URL` or the request Host. If that drifts from the
 * client’s actual API base (wrong env, CDN vs origin, etc.), uploads hit the wrong host and R2 stays empty.
 */
export function normalizeR2ProxyUploadUrl(apiBaseRaw: string, proxyUploadUrl: string | undefined): string | undefined {
  const proxy = proxyUploadUrl?.trim();
  if (!proxy) return undefined;
  try {
    const p = new URL(proxy);
    if (!p.pathname.startsWith('/api/r2/proxy-upload/')) return proxy;
    const api = new URL(apiBaseRaw.replace(/\/$/, ''));
    return `${api.origin}${p.pathname}${p.search}`;
  } catch {
    return proxy;
  }
}

/**
 * Prefer Circle’s POST proxy when the server provides it (avoids R2 CORS / flaky direct PUT on web
 * and some native networking stacks). Falls back to presigned PUT.
 */
export async function uploadBytesAfterPresign(
  presign: PresignPayload,
  contentType: string,
  body: ArrayBuffer | Blob,
  opts?: {
    onProgress?: (loadedBytes: number, totalBytes: number) => void;
  }
): Promise<{ publicUrl: string }> {
  const proxyUrl = normalizeR2ProxyUploadUrl(circleApiBaseUrl(), presign.proxyUploadUrl)?.trim();
  const asBlob = body instanceof Blob ? body : new Blob([body], { type: contentType });
  const totalBytes = asBlob.size || (body instanceof ArrayBuffer ? body.byteLength : 0);

  const uploadWithXhr = (url: string, method: 'POST' | 'PUT') =>
    new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      xhr.responseType = 'text';
      xhr.setRequestHeader('Content-Type', contentType);
      xhr.upload.onprogress = (ev) => {
        if (!opts?.onProgress) return;
        if (ev.lengthComputable) opts.onProgress(ev.loaded, ev.total || totalBytes);
      };
      xhr.onerror = () => reject(new Error('network_upload_failed'));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          if (opts?.onProgress) opts.onProgress(totalBytes, totalBytes);
          resolve();
          return;
        }
        reject(new Error(xhr.responseText || `upload HTTP ${xhr.status}`));
      };
      xhr.send(asBlob);
    });

  if (proxyUrl) {
    if (typeof XMLHttpRequest !== 'undefined') {
      await uploadWithXhr(proxyUrl, 'POST');
      return { publicUrl: presign.publicUrl };
    }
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
    if (opts?.onProgress) opts.onProgress(totalBytes, totalBytes);
    return { publicUrl: data.publicUrl };
  }

  if (typeof XMLHttpRequest !== 'undefined') {
    await uploadWithXhr(presign.uploadUrl, 'PUT');
    return { publicUrl: presign.publicUrl };
  }

  const put = await fetch(presign.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body,
  });
  if (!put.ok) {
    throw new Error(`R2 PUT failed: ${put.status}`);
  }
  if (opts?.onProgress) opts.onProgress(totalBytes, totalBytes);
  return { publicUrl: presign.publicUrl };
}
