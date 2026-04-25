import { Platform } from 'react-native';

import type { VoiceCapturePayload } from './voiceSend';

const STT_TIMEOUT_MS = 15_000;
const MAX_TRANSCRIPT_LEN = 4000;

type ExpoSpeechRecognitionResultEvent = {
  isFinal?: boolean;
  results?: Array<{ transcript?: string }>;
};

type SpeechModuleLike = {
  addListener: (
    eventName: 'result' | 'error' | 'end',
    listener: (event: ExpoSpeechRecognitionResultEvent) => void
  ) => { remove: () => void };
  abort: () => void;
  start: (opts: {
    lang: string;
    interimResults: boolean;
    maxAlternatives: number;
    addsPunctuation: boolean;
    audioSource: { uri: string };
  }) => void;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  isRecognitionAvailable?: () => boolean;
};

function getSpeechModule(): SpeechModuleLike | null {
  try {
    // Lazy require prevents startup crash when native module is unavailable.
    const m = require('expo-speech-recognition') as {
      ExpoSpeechRecognitionModule?: SpeechModuleLike;
    };
    return m?.ExpoSpeechRecognitionModule ?? null;
  } catch {
    return null;
  }
}

function compactTranscript(raw: string): string {
  const t = raw.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.slice(0, MAX_TRANSCRIPT_LEN);
}

function topTranscript(event: ExpoSpeechRecognitionResultEvent): string {
  const first = Array.isArray(event.results) && event.results.length > 0 ? event.results[0] : null;
  const raw = first && typeof first.transcript === 'string' ? first.transcript : '';
  return compactTranscript(raw);
}

async function transcribeFileUri(
  fileUri: string,
  speechModule: SpeechModuleLike
): Promise<string | null> {
  return new Promise((resolve) => {
    let settled = false;
    let best = '';

    const finish = (value: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      subResult.remove();
      subError.remove();
      subEnd.remove();
      try {
        speechModule.abort();
      } catch {
        /* no-op */
      }
      resolve(value);
    };

    const subResult = speechModule.addListener('result', (event) => {
      const t = topTranscript(event);
      if (t) best = t;
      if (event.isFinal) finish(best || null);
    });
    const subError = speechModule.addListener('error', () => finish(best || null));
    const subEnd = speechModule.addListener('end', () => finish(best || null));

    const timer = setTimeout(() => finish(best || null), STT_TIMEOUT_MS);

    try {
      speechModule.start({
        lang: 'en-US',
        interimResults: false,
        maxAlternatives: 1,
        addsPunctuation: true,
        audioSource: { uri: fileUri },
      });
    } catch {
      finish(null);
    }
  });
}

/** On-device STT from a local `file:` / `content:` URI (iOS / Android). Web returns null. */
export async function transcribeFromLocalFileUri(fileUri: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const speechModule = getSpeechModule();
  if (!speechModule) return null;
  const uri = fileUri.trim();
  if (!uri) return null;
  if (typeof speechModule.isRecognitionAvailable === 'function') {
    if (!speechModule.isRecognitionAvailable()) return null;
  }
  try {
    const perm = await speechModule.requestPermissionsAsync();
    if (!perm.granted) return null;
  } catch {
    return null;
  }
  return transcribeFileUri(uri, speechModule);
}

export async function transcribeVoicePayload(payload: VoiceCapturePayload): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (!('fileUri' in payload)) return null;
  const uri = payload.fileUri?.trim();
  if (!uri) return null;
  return transcribeFromLocalFileUri(uri);
}
