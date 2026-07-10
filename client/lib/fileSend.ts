import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

import { normalizeR2ProxyUploadUrl, uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './circleApiEnv';
import { beginDropUpload, completeDropUpload, failDropUpload } from './dropsUploadProgress';

export type PickedFileUpload = {
  publicUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

function extFromName(name: string): string {
  const i = name.lastIndexOf('.');
  if (i < 0) return 'bin';
  return name.slice(i + 1).toLowerCase().slice(0, 12) || 'bin';
}

async function presignAndUpload(
  contentType: string,
  ext: string,
  body: ArrayBuffer,
  fileName: string
): Promise<PickedFileUpload> {
  const uploadId = beginDropUpload(`Uploading ${fileName}`, body.byteLength);
  const api = circleApiBaseUrl();
  try {
    const meta = await fetch(`${api}/api/r2/presign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'file', ext, contentType }),
    });
    if (!meta.ok) {
      const t = await meta.text();
      throw new Error(t || `presign HTTP ${meta.status}`);
    }
    const data = (await meta.json()) as { uploadUrl?: string; publicUrl?: string; proxyUploadUrl?: string };
    if (!data.uploadUrl || !data.publicUrl) throw new Error('Bad presign response');
    await uploadBytesAfterPresign(
      { uploadUrl: data.uploadUrl, publicUrl: data.publicUrl, proxyUploadUrl: normalizeR2ProxyUploadUrl(api, data.proxyUploadUrl) },
      body,
      contentType
    );
    completeDropUpload(uploadId);
    return {
      publicUrl: data.publicUrl,
      fileName,
      mimeType: contentType,
      sizeBytes: body.byteLength,
    };
  } catch (e) {
    failDropUpload(uploadId, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

export async function pickAndUploadDocument(): Promise<PickedFileUpload | null> {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined') return null;
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '*/*';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        try {
          const buf = await file.arrayBuffer();
          const out = await presignAndUpload(file.type || 'application/octet-stream', extFromName(file.name), buf, file.name);
          resolve(out);
        } catch {
          resolve(null);
        }
      };
      input.click();
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pick, types } = require('@react-native-documents/picker') as typeof import('@react-native-documents/picker');
  const results = await pick({ type: [types.allFiles], allowMultiSelection: false });
  const file = results[0];
  if (!file?.uri) return null;
  const name = file.name || 'file';
  const mime = file.type || 'application/octet-stream';
  const buf = await FileSystem.readAsStringAsync(file.uri, { encoding: 'base64' });
  const binary = Uint8Array.from(atob(buf), (c) => c.charCodeAt(0));
  return presignAndUpload(mime, extFromName(name), binary.buffer, name);
}

export function documentPayloadFromUpload(file: PickedFileUpload): Record<string, unknown> {
  return {
    type: 'document',
    mediaUrl: file.publicUrl,
    fileName: file.fileName,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
  };
}

export type DocumentMeta = {
  fileName: string;
  mimeType: string;
  mediaUrl: string;
  sizeBytes?: number;
};

export function parseDocumentMessage(row: {
  mediaUrl?: string;
  text?: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
}): DocumentMeta | null {
  const url = typeof row.mediaUrl === 'string' ? row.mediaUrl.trim() : '';
  if (!url) return null;
  return {
    mediaUrl: url,
    fileName: row.fileName || row.text || 'File',
    mimeType: row.mimeType || 'application/octet-stream',
    sizeBytes: row.sizeBytes,
  };
}
