import AsyncStorage from '@react-native-async-storage/async-storage';

import type { FeatureUsageKey, OnboardingStepId } from './guideTypes';

const PREFIX = 'circle_guide_v1';
const KEY_INTRO_DONE = `${PREFIX}_intro_done`;
const KEY_INTRO_STEP = `${PREFIX}_intro_step`;
const KEY_HINT_DISMISSED = `${PREFIX}_hint_dismissed`;
const KEY_FEATURE_USAGE = `${PREFIX}_feature_usage`;
const KEY_PERSONALIZE = `${PREFIX}_personalize_prefs`;

export type PersonalizePrefs = {
  learnGestures: boolean;
  smartHints: boolean;
  quietNotifications: boolean;
};

const DEFAULT_PERSONALIZE: PersonalizePrefs = {
  learnGestures: true,
  smartHints: true,
  quietNotifications: false,
};

export async function loadIntroProgress(): Promise<{
  completed: boolean;
  lastStep: OnboardingStepId | null;
}> {
  const [done, step] = await Promise.all([
    AsyncStorage.getItem(KEY_INTRO_DONE),
    AsyncStorage.getItem(KEY_INTRO_STEP),
  ]);
  return {
    completed: done === '1',
    lastStep: (step as OnboardingStepId) || null,
  };
}

export async function saveIntroStep(step: OnboardingStepId): Promise<void> {
  await AsyncStorage.setItem(KEY_INTRO_STEP, step);
}

export async function markIntroCompleted(): Promise<void> {
  await AsyncStorage.multiSet([
    [KEY_INTRO_DONE, '1'],
    [KEY_INTRO_STEP, 'personalize'],
  ]);
}

export async function resetIntroForReplay(): Promise<void> {
  await AsyncStorage.multiRemove([KEY_INTRO_DONE, KEY_INTRO_STEP]);
}

export async function loadPersonalizePrefs(): Promise<PersonalizePrefs> {
  try {
    const raw = await AsyncStorage.getItem(KEY_PERSONALIZE);
    if (!raw) return { ...DEFAULT_PERSONALIZE };
    return { ...DEFAULT_PERSONALIZE, ...(JSON.parse(raw) as PersonalizePrefs) };
  } catch {
    return { ...DEFAULT_PERSONALIZE };
  }
}

export async function savePersonalizePrefs(prefs: PersonalizePrefs): Promise<void> {
  await AsyncStorage.setItem(KEY_PERSONALIZE, JSON.stringify(prefs));
}

type UsageMap = Partial<Record<FeatureUsageKey, number>>;

export async function loadFeatureUsage(): Promise<UsageMap> {
  try {
    const raw = await AsyncStorage.getItem(KEY_FEATURE_USAGE);
    if (!raw) return {};
    return JSON.parse(raw) as UsageMap;
  } catch {
    return {};
  }
}

export async function recordFeatureUsed(key: FeatureUsageKey): Promise<void> {
  const map = await loadFeatureUsage();
  map[key] = (map[key] ?? 0) + 1;
  await AsyncStorage.setItem(KEY_FEATURE_USAGE, JSON.stringify(map));
}

export async function dismissHint(hintId: string): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY_HINT_DISMISSED);
  const set = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
  set.add(hintId);
  await AsyncStorage.setItem(KEY_HINT_DISMISSED, JSON.stringify([...set]));
}

export async function isHintDismissed(hintId: string): Promise<boolean> {
  const raw = await AsyncStorage.getItem(KEY_HINT_DISMISSED);
  if (!raw) return false;
  try {
    return (JSON.parse(raw) as string[]).includes(hintId);
  } catch {
    return false;
  }
}
