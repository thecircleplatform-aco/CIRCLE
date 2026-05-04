import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { readCircleApiJson } from './circleMessagesApi';
import { getMemoryAccessToken, sessionHeaders } from './circleSession';

export type AiSupportVoiceComposerBody = {
  transcript?: string;
  audioBase64?: string;
  audioMimeType?: string;
};

/**
 * Cleans speech-to-text and/or transcribes a short recording for the AI Support composer (server Gemini).
 */
export async function requestAiSupportVoiceComposer(
  userId: string,
  body: AiSupportVoiceComposerBody
): Promise<string> {
  const token = getMemoryAccessToken()?.trim();
  if (!token) throw new Error('not_authenticated');

  const primary = circleApiBaseUrl();
  const candidates = [primary, ...localCircleApiFallbackCandidates(primary)];
  let lastNetwork: Error | null = null;

  for (const base of candidates) {
    const url = `${base.replace(/\/$/, '')}/api/ai-support/voice-composer`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: sessionHeaders(userId),
        body: JSON.stringify(body),
      });
      const data = await readCircleApiJson<{
        ok?: boolean;
        text?: string;
        error?: string;
        reason?: string;
      }>(res, 'ai-support/voice-composer');

      if (!res.ok || !data.ok) {
        const err = String(data.error || '');
        const reason = String(data.reason || '').trim();
        if (res.status === 429) throw new Error('Too many voice requests — try again shortly.');
        if (err === 'gemini_not_configured') throw new Error('Voice cleanup is not available on this server yet.');
        if (err === 'bad_request') throw new Error(reason || 'Invalid voice payload.');
        throw new Error(reason || err || `voice-composer HTTP ${res.status}`);
      }
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (!text) throw new Error('Empty transcription.');
      return text;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/failed to fetch|network request failed|load failed|networkerror/i.test(msg)) {
        lastNetwork = e instanceof Error ? e : new Error(msg);
        continue;
      }
      throw e;
    }
  }

  if (lastNetwork) throw lastNetwork;
  throw new Error('network_unreachable');
}
