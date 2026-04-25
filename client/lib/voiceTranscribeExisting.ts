/**
 * Default (web) build: on-device file transcription is not available.
 * Metro uses `voiceTranscribeExisting.native.ts` on iOS / Android.
 */
export async function transcribeExistingVoiceMessage(_input: {
  mimeType: string;
  mediaUrl?: string;
  audioBase64?: string;
  localPlayUri?: string;
}): Promise<string | null> {
  return null;
}
