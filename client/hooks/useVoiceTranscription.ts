import { useCallback, useEffect, useRef, useState } from 'react';

import { patchVoiceMessageTranscript } from '../lib/circleMessagesApi';
import {
  fetchVoiceTranscriptionMeta,
  processVoiceTranscription,
  translateVoiceTranscription,
} from '../lib/voiceTranscriptionApi';
import type { VoiceTranscriptDisplayMode, VoiceTranscriptMeta } from '../lib/voiceTranscriptionTypes';
import {
  isTranscriptProcessing,
  resolveTranscriptForMode,
  stageLabel,
} from '../lib/voiceTranscriptionTypes';
import { transcribeExistingVoiceMessage } from '../lib/voiceTranscribeExisting';

export type VoiceTranscriptionMedia = {
  mimeType: string;
  mediaUrl?: string;
  audioBase64?: string;
  localPlayUri?: string;
};

type Args = {
  userId: string | null;
  chatId: string | null;
  messageId: string;
  voiceTranscript?: string;
  voiceTranscriptMeta?: VoiceTranscriptMeta;
  preferredLang: string;
  /** Local clip for on-device expo-speech-recognition (native only). */
  voiceMedia?: VoiceTranscriptionMedia;
  /** When false, server pipeline skips DeepSeek polish (device transcript only). */
  aiEnhanceEnabled?: boolean;
  /** Poll while server processes in background */
  pollWhileProcessing?: boolean;
};

function deviceReadyMeta(text: string): VoiceTranscriptMeta {
  const t = text.trim();
  return {
    status: 'ready',
    stage: 'ready',
    originalTranscript: t,
    enhancedTranscript: t,
    source: 'device',
    showAiBadge: false,
    processedAt: Date.now(),
    error: null,
  };
}

export function useVoiceTranscription({
  userId,
  chatId,
  messageId,
  voiceTranscript,
  voiceTranscriptMeta: initialMeta,
  preferredLang,
  voiceMedia,
  aiEnhanceEnabled = false,
  pollWhileProcessing = true,
}: Args) {
  const [meta, setMeta] = useState<VoiceTranscriptMeta | undefined>(initialMeta);
  const [localTranscript, setLocalTranscript] = useState(voiceTranscript?.trim() || '');
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState<VoiceTranscriptDisplayMode>('original');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setLocalTranscript(voiceTranscript?.trim() || '');
  }, [voiceTranscript, messageId]);

  useEffect(() => {
    setMeta(initialMeta);
    if (isTranscriptProcessing(initialMeta)) {
      setExpanded(true);
    }
  }, [initialMeta, messageId]);

  const effectiveTranscript = localTranscript || voiceTranscript?.trim() || '';
  const processing = isTranscriptProcessing(meta);
  const statusLine = processing ? stageLabel(meta?.stage) : '';

  const displayText = resolveTranscriptForMode(meta, effectiveTranscript, mode, preferredLang);

  const panelError =
    error ??
    (meta?.stage === 'failed'
      ? (meta.error?.trim() || 'Transcription unavailable')
      : null);

  const stopPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const refreshMeta = useCallback(async () => {
    if (!userId || !chatId) return null;
    const { meta: next, voiceTranscript: serverText } = await fetchVoiceTranscriptionMeta(
      userId,
      chatId,
      messageId
    );
    if (next) {
      setMeta(next);
      if (next.stage === 'ready') {
        setError(null);
      }
    }
    if (serverText?.trim()) {
      setLocalTranscript(serverText.trim());
    }
    return next;
  }, [userId, chatId, messageId]);

  useEffect(() => {
    if (!pollWhileProcessing || !processing || !userId || !chatId) {
      stopPoll();
      return;
    }
    pollRef.current = setInterval(() => {
      void refreshMeta();
    }, 2200);
    return stopPoll;
  }, [pollWhileProcessing, processing, userId, chatId, refreshMeta, stopPoll]);

  const transcribeOnDevice = useCallback(async (): Promise<string | null> => {
    if (!voiceMedia?.mimeType) return null;
    try {
      return await transcribeExistingVoiceMessage({
        mimeType: voiceMedia.mimeType,
        mediaUrl: voiceMedia.mediaUrl,
        audioBase64: voiceMedia.audioBase64,
        localPlayUri: voiceMedia.localPlayUri,
      });
    } catch {
      return null;
    }
  }, [voiceMedia]);

  const persistDeviceTranscript = useCallback(
    async (text: string) => {
      const t = text.trim();
      if (!t) return;
      setLocalTranscript(t);
      setMeta(deviceReadyMeta(t));
      setError(null);
      if (userId && chatId) {
        try {
          const updated = await patchVoiceMessageTranscript(userId, chatId, messageId, t);
          if (updated.voiceTranscript?.trim()) {
            setLocalTranscript(updated.voiceTranscript.trim());
          }
        } catch {
          /* local meta still shows transcript */
        }
      }
    },
    [userId, chatId, messageId]
  );

  const requestTranscription = useCallback(
    async (seedTranscript?: string) => {
      if (!userId || !chatId) return;
      setBusy(true);
      setError(null);
      setExpanded(true);

      let clientTranscript = seedTranscript?.trim() || effectiveTranscript;
      if (!clientTranscript) {
        setMeta({ status: 'transcribing', stage: 'transcribing', error: null });
        const local = await transcribeOnDevice();
        if (local?.trim()) {
          clientTranscript = local.trim();
          await persistDeviceTranscript(clientTranscript);
          setBusy(false);
          return;
        }
      }

      if (clientTranscript && !aiEnhanceEnabled) {
        await persistDeviceTranscript(clientTranscript);
        setBusy(false);
        return;
      }

      if (!clientTranscript) {
        setBusy(false);
        setError('On-device speech recognition is unavailable. Try again on your phone.');
        setMeta({ status: 'failed', stage: 'failed', error: 'device_stt_unavailable' });
        return;
      }

      try {
        const { meta: next } = await processVoiceTranscription(userId, chatId, messageId, {
          clientTranscript,
          enhance: aiEnhanceEnabled,
          async: true,
        });
        setMeta(next);
        if (next.stage === 'failed') {
          setError(next.error?.trim() || 'Transcription unavailable');
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [
      userId,
      chatId,
      messageId,
      effectiveTranscript,
      transcribeOnDevice,
      persistDeviceTranscript,
      aiEnhanceEnabled,
    ]
  );

  const toggleExpanded = useCallback(() => {
    setExpanded((prev) => {
      const next = !prev;
      if (next && userId && chatId) {
        const hasText = Boolean(
          resolveTranscriptForMode(meta, effectiveTranscript, mode, preferredLang).trim()
        );
        const inFlight = isTranscriptProcessing(meta);
        if (!hasText && !inFlight && !busy) {
          void requestTranscription();
        } else if (!hasText && meta?.stage === 'ready') {
          void refreshMeta();
        }
      }
      return next;
    });
  }, [
    userId,
    chatId,
    meta,
    effectiveTranscript,
    mode,
    preferredLang,
    busy,
    requestTranscription,
    refreshMeta,
  ]);

  const requestTranslate = useCallback(async () => {
    if (!userId || !chatId) return;
    setBusy(true);
    setError(null);
    try {
      const next = await translateVoiceTranscription(userId, chatId, messageId, preferredLang);
      setMeta(next);
      setMode('translated');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [userId, chatId, messageId, preferredLang]);

  return {
    meta,
    expanded,
    setExpanded,
    toggleExpanded,
    mode,
    setMode,
    displayText,
    processing,
    statusLine,
    busy,
    error: panelError,
    requestTranscription,
    requestTranslate,
    refreshMeta,
    showAiBadge:
      aiEnhanceEnabled &&
      meta?.showAiBadge !== false &&
      meta?.source === 'server' &&
      Boolean(meta?.enhancedTranscript?.trim()) &&
      meta.enhancedTranscript?.trim() !== meta.originalTranscript?.trim(),
    detectedLanguage: meta?.detectedLanguage,
    summary: meta?.summary,
    keyPoints: meta?.keyPoints,
  };
}
