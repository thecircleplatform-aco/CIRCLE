import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './circleApiEnv';

const MAX_EDGE = 1600;

export type PickedImageUpload = {
  publicUrl: string;
  contentType: string;
  width: number;
  height: number;
};

async function presignAndPut(
  contentType: string,
  ext: string,
  body: ArrayBuffer
): Promise<{ publicUrl: string }> {
  const api = circleApiBaseUrl();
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

/** Resize/compress then presigned PUT (after preview is already on screen). */
export async function compressAndUploadPickedImage(
  uri: string,
  width: number,
  height: number
): Promise<PickedImageUpload> {
  const manip = await manipulateToJpeg(uri, width, height);
  const buf = await (await fetch(manip.uri)).arrayBuffer();
  const { publicUrl } = await presignAndPut('image/jpeg', 'jpg', buf);
  return {
    publicUrl,
    contentType: 'image/jpeg',
    width: manip.width,
    height: manip.height,
  };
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
