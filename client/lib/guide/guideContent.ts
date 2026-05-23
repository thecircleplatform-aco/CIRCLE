import type {
  GestureDef,
  GuideArticle,
  GuideCategoryId,
  GuideReleaseNote,
  OnboardingStepId,
} from './guideTypes';

export const ONBOARDING_STEPS: OnboardingStepId[] = [
  'welcome',
  'philosophy',
  'gestures',
  'translation',
  'voiceAi',
  'notesCircles',
  'secureChat',
  'notifications',
  'hiddenFeatures',
  'personalize',
];

export const GUIDE_CATEGORIES: {
  id: GuideCategoryId;
  titleKey: string;
  subtitleKey: string;
  color: string;
}[] = [
  { id: 'messaging', titleKey: 'guide.cat.messaging', subtitleKey: 'guide.cat.messagingSub', color: '#2563eb' },
  { id: 'translation', titleKey: 'guide.cat.translation', subtitleKey: 'guide.cat.translationSub', color: '#7c3aed' },
  { id: 'ai', titleKey: 'guide.cat.ai', subtitleKey: 'guide.cat.aiSub', color: '#0891b2' },
  { id: 'calls', titleKey: 'guide.cat.calls', subtitleKey: 'guide.cat.callsSub', color: '#ea580c' },
  { id: 'notes', titleKey: 'guide.cat.notes', subtitleKey: 'guide.cat.notesSub', color: '#16a34a' },
  { id: 'circles', titleKey: 'guide.cat.circles', subtitleKey: 'guide.cat.circlesSub', color: '#229ED9' },
  { id: 'security', titleKey: 'guide.cat.security', subtitleKey: 'guide.cat.securitySub', color: '#059669' },
  { id: 'hidden', titleKey: 'guide.cat.hidden', subtitleKey: 'guide.cat.hiddenSub', color: '#d97706' },
];

export const GESTURES: GestureDef[] = [
  {
    id: 'double-tap',
    gestureKey: 'guide.gesture.doubleTap',
    titleKey: 'guide.gesture.doubleTapTitle',
    descKey: 'guide.gesture.doubleTapDesc',
    practiceType: 'doubleTap',
  },
  {
    id: 'swipe',
    gestureKey: 'guide.gesture.swipe',
    titleKey: 'guide.gesture.swipeTitle',
    descKey: 'guide.gesture.swipeDesc',
    practiceType: 'swipe',
  },
  {
    id: 'triple-tap',
    gestureKey: 'guide.gesture.tripleTap',
    titleKey: 'guide.gesture.tripleTapTitle',
    descKey: 'guide.gesture.tripleTapDesc',
    practiceType: 'tripleTap',
  },
  {
    id: 'long-press',
    gestureKey: 'guide.gesture.longPress',
    titleKey: 'guide.gesture.longPressTitle',
    descKey: 'guide.gesture.longPressDesc',
    practiceType: 'longPress',
  },
  {
    id: 'hold-voice',
    gestureKey: 'guide.gesture.holdVoice',
    titleKey: 'guide.gesture.holdVoiceTitle',
    descKey: 'guide.gesture.holdVoiceDesc',
    practiceType: 'holdVoice',
  },
  {
    id: 'pinch',
    gestureKey: 'guide.gesture.pinch',
    titleKey: 'guide.gesture.pinchTitle',
    descKey: 'guide.gesture.pinchDesc',
    practiceType: 'pinch',
  },
];

export const GUIDE_ARTICLES: GuideArticle[] = [
  {
    id: 'msg-gestures',
    categoryId: 'messaging',
    titleKey: 'guide.article.msgGesturesTitle',
    subtitleKey: 'guide.article.msgGesturesSub',
    bodyKey: 'guide.article.msgGesturesBody',
    tags: ['gesture', 'reply', 'react', 'swipe', 'double tap'],
    interactive: 'gestures',
  },
  {
    id: 'msg-threads',
    categoryId: 'messaging',
    titleKey: 'guide.article.threadsTitle',
    subtitleKey: 'guide.article.threadsSub',
    bodyKey: 'guide.article.threadsBody',
    tags: ['chat', 'dm', 'group'],
  },
  {
    id: 'translate-instant',
    categoryId: 'translation',
    titleKey: 'guide.article.translateInstantTitle',
    subtitleKey: 'guide.article.translateInstantSub',
    bodyKey: 'guide.article.translateInstantBody',
    tags: ['translate', 'triple tap', 'language'],
    interactive: 'translation',
    isNew: true,
  },
  {
    id: 'translate-all',
    categoryId: 'translation',
    titleKey: 'guide.article.translateAllTitle',
    subtitleKey: 'guide.article.translateAllSub',
    bodyKey: 'guide.article.translateAllBody',
    tags: ['translate all', 'multilingual'],
  },
  {
    id: 'ai-companion',
    categoryId: 'ai',
    titleKey: 'guide.article.aiCompanionTitle',
    subtitleKey: 'guide.article.aiCompanionSub',
    bodyKey: 'guide.article.aiCompanionBody',
    tags: ['ai', 'assistant', 'summary'],
  },
  {
    id: 'voice-transcribe',
    categoryId: 'ai',
    titleKey: 'guide.article.voiceTranscribeTitle',
    subtitleKey: 'guide.article.voiceTranscribeSub',
    bodyKey: 'guide.article.voiceTranscribeBody',
    tags: ['voice', 'transcription', 'caption'],
    interactive: 'voice',
  },
  {
    id: 'voice-rooms',
    categoryId: 'calls',
    titleKey: 'guide.article.voiceRoomsTitle',
    subtitleKey: 'guide.article.voiceRoomsSub',
    bodyKey: 'guide.article.voiceRoomsBody',
    tags: ['voice room', 'live', 'audio'],
  },
  {
    id: 'calls-dm',
    categoryId: 'calls',
    titleKey: 'guide.article.callsDmTitle',
    subtitleKey: 'guide.article.callsDmSub',
    bodyKey: 'guide.article.callsDmBody',
    tags: ['call', 'p2p', 'video'],
  },
  {
    id: 'notes-basics',
    categoryId: 'notes',
    titleKey: 'guide.article.notesBasicsTitle',
    subtitleKey: 'guide.article.notesBasicsSub',
    bodyKey: 'guide.article.notesBasicsBody',
    tags: ['notes', 'journal', 'private'],
  },
  {
    id: 'circles-public-private',
    categoryId: 'circles',
    titleKey: 'guide.article.circlesTypesTitle',
    subtitleKey: 'guide.article.circlesTypesSub',
    bodyKey: 'guide.article.circlesTypesBody',
    tags: ['circle', 'public', 'private', 'community'],
  },
  {
    id: 'drops-vs-notes',
    categoryId: 'circles',
    titleKey: 'guide.article.dropsVsNotesTitle',
    subtitleKey: 'guide.article.dropsVsNotesSub',
    bodyKey: 'guide.article.dropsVsNotesBody',
    tags: ['drops', 'notes', 'feed'],
  },
  {
    id: 'secure-vault',
    categoryId: 'security',
    titleKey: 'guide.article.secureVaultTitle',
    subtitleKey: 'guide.article.secureVaultSub',
    bodyKey: 'guide.article.secureVaultBody',
    tags: ['secure', 'hidden', 'fingerprint', 'lock'],
    interactive: 'secure',
  },
  {
    id: 'notify-smart',
    categoryId: 'security',
    titleKey: 'guide.article.notifySmartTitle',
    subtitleKey: 'guide.article.notifySmartSub',
    bodyKey: 'guide.article.notifySmartBody',
    tags: ['notifications', 'quiet', 'grouped'],
  },
  {
    id: 'hidden-shortcuts',
    categoryId: 'hidden',
    titleKey: 'guide.article.hiddenShortcutsTitle',
    subtitleKey: 'guide.article.hiddenShortcutsSub',
    bodyKey: 'guide.article.hiddenShortcutsBody',
    tags: ['shortcut', 'power user', 'secret'],
    isNew: true,
  },
];

export const GUIDE_RELEASE_NOTES: GuideReleaseNote[] = [
  {
    id: 'rn-2-0',
    version: '2.0',
    date: '2026-05-01',
    titleKey: 'guide.release.v20Title',
    summaryKey: 'guide.release.v20Summary',
    highlightKeys: [
      'guide.release.v20H1',
      'guide.release.v20H2',
      'guide.release.v20H3',
    ],
    tags: ['onboarding', 'guide', 'pwa'],
  },
  {
    id: 'rn-1-9',
    version: '1.9',
    date: '2026-03-15',
    titleKey: 'guide.release.v19Title',
    summaryKey: 'guide.release.v19Summary',
    highlightKeys: ['guide.release.v19H1', 'guide.release.v19H2'],
    tags: ['translation', 'voice'],
  },
];

export function searchGuideArticles(query: string): GuideArticle[] {
  const q = query.trim().toLowerCase();
  if (!q) return GUIDE_ARTICLES;
  return GUIDE_ARTICLES.filter((a) => {
    const blob = [a.id, a.categoryId, ...a.tags].join(' ').toLowerCase();
    return blob.includes(q) || a.titleKey.toLowerCase().includes(q);
  });
}

export function articlesForCategory(categoryId: GuideCategoryId): GuideArticle[] {
  return GUIDE_ARTICLES.filter((a) => a.categoryId === categoryId);
}

export function onboardingStepIndex(step: OnboardingStepId): number {
  return ONBOARDING_STEPS.indexOf(step);
}
