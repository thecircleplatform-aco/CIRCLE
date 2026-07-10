import { Asset } from 'expo-asset';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Image, Platform } from 'react-native';
import { uploadAsync, FileSystemUploadType } from 'expo-file-system/legacy';

import { normalizeR2ProxyUploadUrl, uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './circleApiEnv';
import { beginDropUpload, completeDropUpload, failDropUpload, updateDropUpload } from './dropsUploadProgress';

const MAX_EDGE = 1600;

export type PickedImageUpload = {
  publicUrl: string;
  contentType: string;
  width: number;
  height: number;
};

function isNativeUploadUri(uri: string): boolean {
  const u = uri.trim();
  return u.startsWith('file://') || u.startsWith('content://');
}

async function presignAndPut(
  contentType: string,
  ext: string,
  body: ArrayBuffer,
  opts?: {
    progressLabel?: string;
    retry?: () => Promise<PickedImageUpload>;
    /** When set on native, direct R2 PUT can stream from disk (no ArrayBuffer → Blob). */
    fileUri?: string;
  }
): Promise<{ publicUrl: string }> {
  const uploadId = beginDropUpload(opts?.progressLabel || 'Uploading image', body.byteLength, {
    retry: opts?.retry,
  });
  const api = circleApiBaseUrl();
  try {
    const meta = await fetch(`${api}/api/r2/presign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'image', ext, contentType }),
    });
    if (meta.status === 503) {
      let detail = 'Media uploads are disabled (object storage is not configured on the server).';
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
        /* keep msg */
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
    const proxyUrl = normalizeR2ProxyUploadUrl(api, data.proxyUploadUrl);
    const fileUri = opts?.fileUri?.trim();
    if (
      Platform.OS !== 'web' &&
      fileUri &&
      isNativeUploadUri(fileUri) &&
      !proxyUrl
    ) {
      updateDropUpload(uploadId, 0, body.byteLength || 1, 'uploading');
      const out = await uploadAsync(data.uploadUrl, fileUri, {
        httpMethod: 'PUT',
        headers: { 'Content-Type': contentType },
        uploadType: FileSystemUploadType.BINARY_CONTENT,
      });
      if (out.status < 200 || out.status >= 300) {
        throw new Error(`Image upload failed (HTTP ${out.status})`);
      }
      completeDropUpload(uploadId);
      return { publicUrl: data.publicUrl };
    }
    const out = await uploadBytesAfterPresign(
      {
        uploadUrl: data.uploadUrl,
        publicUrl: data.publicUrl,
        proxyUploadUrl: data.proxyUploadUrl,
      },
      contentType,
      body,
      {
        onProgress: (loaded, total) => {
          updateDropUpload(uploadId, loaded, total || body.byteLength, 'uploading');
        },
      }
    );
    completeDropUpload(uploadId);
    return out;
  } catch (e) {
    failDropUpload(uploadId, e instanceof Error ? e.message : String(e));
    throw e;
  }
}

async function manipulateToJpeg(uri: string, width: number, height: number) {
  const longest = Math.max(width || MAX_EDGE, height || MAX_EDGE, 1);
  const actions =
    longest > MAX_EDGE
      ? ([
          width >= height
            ? { resize: { width: MAX_EDGE } as const }
            : { resize: { height: MAX_EDGE } as const },
        ] as ImageManipulator.Action[])
      : ([] as ImageManipulator.Action[]);

  return ImageManipulator.manipulateAsync(uri, actions, {
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
  });
}

/** Picker only — use for instant preview, then `compressAndUploadPickedImage`. */
export async function pickImageAsset(
  mode: 'library' | 'camera'
): Promise<{ uri: string; width: number; height: number } | null> {
  if (mode === 'library') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      return null;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.92,
    });
    if (result.canceled || !result.assets[0]) {
      return null;
    }
    const asset = result.assets[0];
    return {
      uri: asset.uri,
      width: asset.width ?? MAX_EDGE,
      height: asset.height ?? MAX_EDGE,
    };
  }

  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 0.92,
  });
  if (result.canceled || !result.assets[0]) {
    return null;
  }
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    width: asset.width ?? MAX_EDGE,
    height: asset.height ?? MAX_EDGE,
  };
}

/**
 * Upload a bundled GIF (Metro `require`) without re-encoding (keeps animation).
 * Resolves size via `Image.getSize` when available.
 */
export async function uploadBundledGifFromModule(module: number): Promise<PickedImageUpload> {
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) {
    throw new Error('Could not resolve bundled sticker asset');
  }
  let width = 200;
  let height = 200;
  try {
    const sz = await new Promise<{ w: number; h: number }>((resolve, reject) => {
      Image.getSize(
        uri,
        (w, h) => resolve({ w, h }),
        (err) => reject(err)
      );
    });
    width = sz.w;
    height = sz.h;
  } catch {
    /* layout still works with defaults */
  }
  const buf = await (await fetch(uri)).arrayBuffer();
  const { publicUrl } = await presignAndPut('image/gif', 'gif', buf, {
    progressLabel: 'Uploading GIF',
    retry: () => uploadBundledGifFromModule(module),
    fileUri: uri,
  });
  return { publicUrl, contentType: 'image/gif', width, height };
}

/** Resize/compress then presigned PUT (after preview is already on screen). */
export async function compressAndUploadPickedImage(
  uri: string,
  width: number,
  height: number
): Promise<PickedImageUpload> {
  const manip = await manipulateToJpeg(uri, width, height);
  const buf = await (await fetch(manip.uri)).arrayBuffer();
  const { publicUrl } = await presignAndPut('image/jpeg', 'jpg', buf, {
    progressLabel: 'Uploading photo',
    retry: () => compressAndUploadPickedImage(uri, width, height),
    fileUri: manip.uri,
  });
  return {
    publicUrl,
    contentType: 'image/jpeg',
    width: manip.width,
    height: manip.height,
  };
}

/** JPEG already produced (e.g. canvas/data URL on web); uploads without re-encoding when possible. */
export async function uploadPreparedJpeg(
  jpegUriOrDataUrl: string,
  width: number,
  height: number,
  opts?: { progressLabel?: string }
): Promise<PickedImageUpload> {
  if (jpegUriOrDataUrl.startsWith('data:image')) {
    const buf = await (await fetch(jpegUriOrDataUrl)).arrayBuffer();
    const label = opts?.progressLabel ?? 'Uploading photo';
    const { publicUrl } = await presignAndPut('image/jpeg', 'jpg', buf, {
      progressLabel: label,
      retry: () => uploadPreparedJpeg(jpegUriOrDataUrl, width, height, opts),
    });
    return { publicUrl, contentType: 'image/jpeg', width, height };
  }
  return compressAndUploadPickedImage(jpegUriOrDataUrl, width, height);
}

export async function pickImageFromLibrary(): Promise<PickedImageUpload | null> {
  const picked = await pickImageAsset('library');
  if (!picked) {
    return null;
  }
  return compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
}

/** Library multi-select (where supported); uploads each image after compress. */
export async function pickMultipleImagesFromLibrary(max: number): Promise<PickedImageUpload[]> {
  const lim = Math.max(1, Math.min(24, max));
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return [];
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.92,
    allowsMultipleSelection: true,
    selectionLimit: lim,
  });
  if (result.canceled || !result.assets?.length) {
    return [];
  }
  const out: PickedImageUpload[] = [];
  for (const asset of result.assets.slice(0, lim)) {
    const uploaded = await compressAndUploadPickedImage(
      asset.uri,
      asset.width ?? MAX_EDGE,
      asset.height ?? MAX_EDGE
    );
    out.push(uploaded);
  }
  return out;
}

export async function captureImageWithCamera(): Promise<PickedImageUpload | null> {
  const picked = await pickImageAsset('camera');
  if (!picked) {
    return null;
  }
  return compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
}
