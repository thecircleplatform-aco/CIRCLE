import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { Platform } from 'react-native';

const MAX_EDGE = 1280;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(bytes.length, i + chunk)));
  }
  return btoa(binary);
}

/**
 * Compress to JPEG for Gemini payloads and yield raw base64 (no data: prefix).
 */
export async function encodeImageUriForGemini(
  uri: string,
  width: number,
  height: number
): Promise<{ base64: string; mimeType: string }> {
  const w = Number(width) || MAX_EDGE;
  const h = Number(height) || MAX_EDGE;
  const longest = Math.max(w, h, 1);
  /** @type {ImageManipulator.Action[]} */
  const actions =
    longest > MAX_EDGE
      ? [(w >= h ? { resize: { width: MAX_EDGE } as const } : { resize: { height: MAX_EDGE } as const })]
      : [];
  const manip = await ImageManipulator.manipulateAsync(uri, actions, {
    compress: 0.82,
    format: ImageManipulator.SaveFormat.JPEG,
  });
  const mimeType = 'image/jpeg';

  if (Platform.OS === 'web') {
    const buf = await (await fetch(manip.uri)).arrayBuffer();
    return { base64: arrayBufferToBase64(buf), mimeType };
  }

  const base64 = await FileSystem.readAsStringAsync(manip.uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { base64: base64.trim(), mimeType };
}
