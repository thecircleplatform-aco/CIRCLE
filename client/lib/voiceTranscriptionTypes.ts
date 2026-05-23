export type VoiceTranscriptStage =
  | 'queued'
  | 'transcribing'
  | 'enhancing'
  | 'translating'
  | 'ready'
  | 'failed';

export type VoiceTranscriptMeta = {
  status: VoiceTranscriptStage;
  stage: VoiceTranscriptStage;
  detectedLanguage?: string | null;
  originalTranscript?: string;
  enhancedTranscript?: string;
  translations?: Record<string, string>;
  summary?: string | null;
  keyPoints?: string[];
  highlights?: Array<{ text: string; startMs?: number; endMs?: number }>;
  error?: string | null;
  processedAt?: number;
  source?: 'device' | 'server';
  showAiBadge?: boolean;
};

export type VoiceTranscriptDisplayMode = 'original' | 'enhanced' | 'translated';

export function stageLabel(stage: VoiceTranscriptStage | undefined): string {
  switch (stage) {
    case 'queued':
      return 'Understanding voice message…';
    case 'transcribing':
      return 'Transcribing…';
    case 'enhancing':
      return 'Improving clarity…';
    case 'translating':
      return 'Translating…';
    case 'ready':
      return '';
    case 'failed':
      return 'Transcription unavailable';
    default:
      return 'Processing…';
  }
}

export function resolveTranscriptForMode(
  meta: VoiceTranscriptMeta | undefined,
  voiceTranscript: string | undefined,
  mode: VoiceTranscriptDisplayMode,
  targetLang: string
): string {
  const fallback = voiceTranscript?.trim() || '';
  if (!meta) return fallback;
  if (mode === 'original') {
    return meta.originalTranscript?.trim() || fallback;
  }
  if (mode === 'translated') {
    const tr = meta.translations?.[targetLang]?.trim();
    if (tr) return tr;
    return meta.enhancedTranscript?.trim() || meta.originalTranscript?.trim() || fallback;
  }
  return meta.enhancedTranscript?.trim() || meta.originalTranscript?.trim() || fallback;
}

export function isTranscriptProcessing(meta: VoiceTranscriptMeta | undefined): boolean {
  if (!meta) return false;
  return meta.stage !== 'ready' && meta.stage !== 'failed';
}
