import type { FeatureUsageKey } from './guideTypes';
import { dismissHint, isHintDismissed, loadFeatureUsage, loadPersonalizePrefs } from './guideStorage';

export type FeatureHint = {
  id: string;
  featureKey: FeatureUsageKey;
  titleKey: string;
  bodyKey: string;
  minDaysSinceInstall?: number;
};

/** Soft contextual hints — shown at most once per hint id when feature unused. */
export const FEATURE_HINTS: FeatureHint[] = [
  {
    id: 'hint-triple-translate',
    featureKey: 'tripleTapTranslate',
    titleKey: 'guide.hint.tripleTranslateTitle',
    bodyKey: 'guide.hint.tripleTranslateBody',
  },
  {
    id: 'hint-translation',
    featureKey: 'translation',
    titleKey: 'guide.hint.translationTitle',
    bodyKey: 'guide.hint.translationBody',
  },
  {
    id: 'hint-voice-transcribe',
    featureKey: 'voiceTranscription',
    titleKey: 'guide.hint.voiceTranscribeTitle',
    bodyKey: 'guide.hint.voiceTranscribeBody',
  },
  {
    id: 'hint-secure-chat',
    featureKey: 'secureChat',
    titleKey: 'guide.hint.secureChatTitle',
    bodyKey: 'guide.hint.secureChatBody',
  },
  {
    id: 'hint-notes',
    featureKey: 'notes',
    titleKey: 'guide.hint.notesTitle',
    bodyKey: 'guide.hint.notesBody',
  },
];

export async function pickNextFeatureHint(): Promise<FeatureHint | null> {
  const prefs = await loadPersonalizePrefs();
  if (!prefs.smartHints) return null;

  const usage = await loadFeatureUsage();
  for (const hint of FEATURE_HINTS) {
    if ((usage[hint.featureKey] ?? 0) > 0) continue;
    if (await isHintDismissed(hint.id)) continue;
    return hint;
  }
  return null;
}

export async function dismissFeatureHint(hintId: string): Promise<void> {
  await dismissHint(hintId);
}
