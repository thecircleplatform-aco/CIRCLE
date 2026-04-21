import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { Platform } from 'react-native';
import type { AppUiLang } from './appUiLang';
import { mapLocaleTagToAppUiLang } from './appUiLang';

const STORAGE_KEY = 'circle_app_ui_lang_v1';

export function readDeviceLanguageTag(): string {
  try {
    const list = Localization.getLocales?.();
    const tag = list?.[0]?.languageTag;
    if (tag && typeof tag === 'string') return tag;
  } catch {
    /* optional native module */
  }
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || 'en-US';
  } catch {
    return 'en-US';
  }
}

export function inferAppUiLangFromDevice(): AppUiLang {
  return mapLocaleTagToAppUiLang(readDeviceLanguageTag());
}

export async function loadStoredAppUiLang(): Promise<AppUiLang | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    if (raw === 'en' || raw === 'zh' || raw === 'ja' || raw === 'id' || raw === 'ko') return raw;
  } catch {
    /* */
  }
  return null;
}

export async function saveStoredAppUiLang(lang: AppUiLang): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* */
  }
}
