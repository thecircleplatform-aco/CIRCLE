import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { uploadBytesAfterPresign } from './r2Upload';
import { circleApiBaseUrl } from './voiceSend';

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

export async function captureImageWithCamera(): Promise<PickedImageUpload | null> {
  const picked = await pickImageAsset('camera');
  if (!picked) {
    return null;
  }
  return compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
}
