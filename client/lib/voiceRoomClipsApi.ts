import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { readCircleApiJson } from './circleMessagesApi';
import type { VoiceTranscriptMeta } from './voiceTranscriptionTypes';

export type VoiceRoomClip = {
  id: string;
  roomId: string;
  chatId: string | null;
  circleId: string | null;
  createdBy: string;
  title: string | null;
  mediaUrl: string;
  mimeType: string;
  durationMs: number | null;
  clipStartMs: number | null;
  clipEndMs: number | null;
  voiceTranscript: string | null;
  voiceTranscriptMeta: VoiceTranscriptMeta | null;
  createdAt: number;
};

export async function listVoiceRoomClips(
  userId: string,
  roomId: string
): Promise<VoiceRoomClip[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-rooms/${encodeURIComponent(roomId)}/clips`, {
    headers: sessionHeaders(userId),
  });
  const data = await readCircleApiJson<{ ok?: boolean; clips?: VoiceRoomClip[]; error?: string }>(
    res,
    'voice room clips'
  );
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `HTTP ${res.status}`));
  }
  return Array.isArray(data.clips) ? data.clips : [];
}

export async function createVoiceRoomClip(
  userId: string,
  roomId: string,
  body: {
    mediaUrl: string;
    mimeType: string;
    durationMs?: number;
    title?: string;
    clipStartMs?: number;
    clipEndMs?: number;
    autoTranscribe?: boolean;
  }
): Promise<VoiceRoomClip> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-rooms/${encodeURIComponent(roomId)}/clips`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await readCircleApiJson<{ ok?: boolean; clip?: VoiceRoomClip; error?: string }>(
    res,
    'create voice room clip'
  );
  if (!res.ok || !data.clip) {
    throw new Error(apiErrorOrHttpFallback(data.error, `HTTP ${res.status}`));
  }
  return data.clip;
}

export async function processVoiceRoomClipTranscription(
  userId: string,
  roomId: string,
  clipId: string,
  opts?: { clientTranscript?: string; async?: boolean }
): Promise<{ meta: VoiceTranscriptMeta; clip?: VoiceRoomClip }> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/voice-rooms/${encodeURIComponent(roomId)}/clips/${encodeURIComponent(clipId)}/voice-transcription/process`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientTranscript: opts?.clientTranscript,
        async: opts?.async !== false,
      }),
    }
  );
  const data = await readCircleApiJson<{
    ok?: boolean;
    meta?: VoiceTranscriptMeta;
    clip?: VoiceRoomClip;
    error?: string;
  }>(res, 'clip transcription');
  if (!res.ok || !data.meta) {
    throw new Error(apiErrorOrHttpFallback(data.error, `HTTP ${res.status}`));
  }
  return { meta: data.meta, clip: data.clip };
}

export async function translateVoiceRoomClip(
  userId: string,
  roomId: string,
  clipId: string,
  targetLang: string
): Promise<VoiceTranscriptMeta> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/voice-rooms/${encodeURIComponent(roomId)}/clips/${encodeURIComponent(clipId)}/voice-transcription/translate`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLang }),
    }
  );
  const data = await readCircleApiJson<{ ok?: boolean; meta?: VoiceTranscriptMeta; error?: string }>(
    res,
    'clip translate'
  );
  if (!res.ok || !data.meta) {
    throw new Error(apiErrorOrHttpFallback(data.error, `HTTP ${res.status}`));
  }
  return data.meta;
}
