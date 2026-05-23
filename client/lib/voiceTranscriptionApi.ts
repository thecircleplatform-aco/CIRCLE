import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { readCircleApiJson } from './circleMessagesApi';
import type { ServerMessage } from './circleMessagesApi';
import type { VoiceTranscriptMeta } from './voiceTranscriptionTypes';

export type VoiceTranscriptionPrefs = {
  autoTranscribeEnabled: boolean;
  aiEnhanceEnabled: boolean;
  showAiBadge: boolean;
  preferredLang: string;
};

export type VoiceSearchHit = {
  messageId: string;
  score: number;
  snippet: string;
  sentAt: number;
};

export async function fetchVoiceTranscriptionPrefs(
  userId: string
): Promise<VoiceTranscriptionPrefs> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-transcription/preferences`, {
    headers: sessionHeaders(userId),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `prefs HTTP ${res.status}`)
    );
  }
  return {
    autoTranscribeEnabled: Boolean(data.autoTranscribeEnabled),
    aiEnhanceEnabled: Boolean(data.aiEnhanceEnabled),
    showAiBadge: Boolean(data.showAiBadge),
    preferredLang: String(data.preferredLang ?? 'en'),
  };
}

export async function saveVoiceTranscriptionPrefs(
  userId: string,
  body: Partial<VoiceTranscriptionPrefs>
): Promise<VoiceTranscriptionPrefs> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/voice-transcription/preferences`, {
    method: 'PUT',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `prefs HTTP ${res.status}`)
    );
  }
  return fetchVoiceTranscriptionPrefs(userId);
}

export async function processVoiceTranscription(
  userId: string,
  chatId: string,
  messageId: string,
  opts?: {
    clientTranscript?: string;
    enhance?: boolean;
    targetLang?: string;
    summarize?: boolean;
    async?: boolean;
  }
): Promise<{ meta: VoiceTranscriptMeta; message?: ServerMessage; accepted?: boolean }> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/voice-transcription/process`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientTranscript: opts?.clientTranscript,
        enhance: opts?.enhance,
        targetLang: opts?.targetLang,
        summarize: opts?.summarize,
        async: opts?.async !== false,
      }),
    }
  );
  const data = await readCircleApiJson<{
    ok?: boolean;
    meta?: VoiceTranscriptMeta;
    message?: ServerMessage;
    accepted?: boolean;
    error?: string;
    reason?: string;
  }>(res, 'voice-transcription');
  if (!res.ok) {
    const err = data.error || 'transcription_failed';
    throw new Error(
      err === 'transcription_not_configured'
        ? 'Voice transcription is not configured on the server (add GEMINI_API_KEY and DEEPSEEK_API_KEY).'
        : apiErrorOrHttpFallback(err, `transcription HTTP ${res.status}`)
    );
  }
  if (!data.meta) throw new Error('No transcription metadata in response');
  return { meta: data.meta, message: data.message, accepted: data.accepted };
}

export async function fetchVoiceTranscriptionMeta(
  userId: string,
  chatId: string,
  messageId: string
): Promise<{ meta: VoiceTranscriptMeta | null; voiceTranscript: string | null }> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/voice-transcription`,
    { headers: sessionHeaders(userId) }
  );
  const data = await readCircleApiJson<{
    ok?: boolean;
    meta?: VoiceTranscriptMeta | null;
    voiceTranscript?: string | null;
    error?: string;
  }>(res, 'voice-transcription status');
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `HTTP ${res.status}`));
  }
  return {
    meta: data.meta ?? null,
    voiceTranscript: typeof data.voiceTranscript === 'string' ? data.voiceTranscript : null,
  };
}

export async function translateVoiceTranscription(
  userId: string,
  chatId: string,
  messageId: string,
  targetLang: string
): Promise<VoiceTranscriptMeta> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/voice-transcription/translate`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetLang }),
    }
  );
  const data = await readCircleApiJson<{ ok?: boolean; meta?: VoiceTranscriptMeta; error?: string }>(
    res,
    'voice-transcription translate'
  );
  if (!res.ok || !data.meta) {
    throw new Error(apiErrorOrHttpFallback(data.error, `translate HTTP ${res.status}`));
  }
  return data.meta;
}

export async function deleteVoiceTranscription(
  userId: string,
  chatId: string,
  messageId: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/voice-transcription`,
    { method: 'DELETE', headers: sessionHeaders(userId) }
  );
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(apiErrorOrHttpFallback(data.error, `delete HTTP ${res.status}`));
  }
}

export async function searchVoiceTranscripts(
  userId: string,
  chatId: string,
  query: string
): Promise<VoiceSearchHit[]> {
  const api = circleApiBaseUrl();
  const q = encodeURIComponent(query.trim());
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/voice-transcripts/search?q=${q}`,
    { headers: sessionHeaders(userId) }
  );
  const data = await readCircleApiJson<{ ok?: boolean; results?: VoiceSearchHit[]; error?: string }>(
    res,
    'voice search'
  );
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `search HTTP ${res.status}`));
  }
  return Array.isArray(data.results) ? data.results : [];
}
