import * as FileSystem from 'expo-file-system/legacy';

import { transcribeFromLocalFileUri } from './voiceStt';

function extForVoiceMime(mime: string): string {
  const m = mime.toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('m4a') || m.includes('mp4')) return 'm4a';
  return 'm4a';
}

/**
 * Run on-device speech-to-text on an existing chat voice clip (R2 URL, inline base64, or local file).
 * Caller persists the result with `patchVoiceMessageTranscript`.
 */
export async function transcribeExistingVoiceMessage(input: {
  mimeType: string;
  mediaUrl?: string;
  audioBase64?: string;
  localPlayUri?: string;
}): Promise<string | null> {
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) return null;

  const ext = extForVoiceMime(input.mimeType || '');
  const tmp = `${baseDir}voice-msg-stt-${Date.now()}-${Math.random().toString(16).slice(2)}.${ext}`;
  let pathToDelete: string | null = null;

  try {
    const local = input.localPlayUri?.trim();
    if (local && (local.startsWith('file:') || local.startsWith('content:'))) {
      return transcribeFromLocalFileUri(local);
    }

    const url = input.mediaUrl?.trim();
    if (url) {
      const res = await FileSystem.downloadAsync(url, tmp);
      if (res.status !== 200) return null;
      pathToDelete = res.uri;
      return transcribeFromLocalFileUri(res.uri);
    }

    const b64 = input.audioBase64?.trim();
    if (b64) {
      await FileSystem.writeAsStringAsync(tmp, b64, {
        encoding: FileSystem.EncodingType.Base64,
      });
      pathToDelete = tmp;
      return transcribeFromLocalFileUri(tmp);
    }

    return null;
  } finally {
    if (pathToDelete) {
      try {
        await FileSystem.deleteAsync(pathToDelete, { idempotent: true });
      } catch {
        /* no-op */
      }
    }
  }
}
