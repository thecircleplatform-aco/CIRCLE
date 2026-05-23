export type GuideCategoryId =
  | 'messaging'
  | 'translation'
  | 'ai'
  | 'calls'
  | 'notes'
  | 'circles'
  | 'security'
  | 'hidden';

export type FeatureUsageKey =
  | 'translation'
  | 'translateAll'
  | 'voiceTranscription'
  | 'secureChat'
  | 'notes'
  | 'circles'
  | 'voiceRoom'
  | 'gestureReply'
  | 'gestureReact'
  | 'tripleTapTranslate';

export type OnboardingStepId =
  | 'welcome'
  | 'philosophy'
  | 'gestures'
  | 'translation'
  | 'voiceAi'
  | 'notesCircles'
  | 'secureChat'
  | 'notifications'
  | 'hiddenFeatures'
  | 'personalize';

export type GuideArticle = {
  id: string;
  categoryId: GuideCategoryId;
  titleKey: string;
  subtitleKey: string;
  bodyKey: string;
  tags: string[];
  interactive?: 'gestures' | 'translation' | 'voice' | 'secure';
  isNew?: boolean;
};

export type GuideReleaseNote = {
  id: string;
  version: string;
  date: string;
  titleKey: string;
  summaryKey: string;
  highlightKeys: string[];
  tags: string[];
};

export type GestureDef = {
  id: string;
  gestureKey: string;
  titleKey: string;
  descKey: string;
  practiceType: 'doubleTap' | 'swipe' | 'tripleTap' | 'longPress' | 'holdVoice' | 'pinch';
};
