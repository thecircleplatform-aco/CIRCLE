import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { Platform } from 'react-native';
import type { AppUiLang } from './appUiLang';
import { mapLocaleTagToAppUiLang } from './appUiLang';

const STORAGE_KEY = 'circle_app_ui_lang_v1';
const AUTO_LOCALE_FLAG_KEY = 'circle_app_ui_lang_auto_v1';

/** Greater China region codes → Simplified Chinese UI. */
const ZH_REGION_CODES = new Set(['CN', 'HK', 'MO', 'TW']);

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

export function readDeviceRegionCode(): string | null {
  try {
    const list = Localization.getLocales?.();
    const code = list?.[0]?.regionCode;
    if (code && typeof code === 'string') return code.trim().toUpperCase();
  } catch {
    /* optional native module */
  }
  return null;
}

export function inferAppUiLangFromDeviceAndRegion(): AppUiLang {
  const tagLang = mapLocaleTagToAppUiLang(readDeviceLanguageTag());
  if (tagLang !== 'en') return tagLang;
  const region = readDeviceRegionCode();
  if (region && ZH_REGION_CODES.has(region)) return 'zh';
  return 'en';
}

export function inferAppUiLangFromDevice(): AppUiLang {
  return inferAppUiLangFromDeviceAndRegion();
}

export async function loadAutoLocaleApplied(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(AUTO_LOCALE_FLAG_KEY)) === 'applied';
  } catch {
    return false;
  }
}

export async function markAutoLocaleApplied(): Promise<void> {
  try {
    await AsyncStorage.setItem(AUTO_LOCALE_FLAG_KEY, 'applied');
  } catch {
    /* */
  }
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
