/** In-app UI language (not the same as every Google Translate target). */
export type AppUiLang = 'en' | 'zh' | 'ja' | 'id' | 'ko';

export type AppUiLangOption = {
  key: AppUiLang;
  /** Native name shown in the picker */
  label: string;
  /** BCP-47 target for `saveTranslationPrefs` / chat translation */
  translationTarget: string;
};

export const APP_UI_LANG_OPTIONS: AppUiLangOption[] = [
  { key: 'en', label: 'English', translationTarget: 'en' },
  { key: 'zh', label: '简体中文', translationTarget: 'zh-CN' },
  { key: 'ja', label: '日本語', translationTarget: 'ja' },
  { key: 'id', label: 'Bahasa Indonesia', translationTarget: 'id' },
  { key: 'ko', label: '한국어', translationTarget: 'ko' },
];

export function mapLocaleTagToAppUiLang(tag: string): AppUiLang {
  const t = (tag || 'en').toLowerCase().replace('_', '-');
  if (t.startsWith('zh')) return 'zh';
  if (t.startsWith('ja')) return 'ja';
  if (t.startsWith('id')) return 'id';
  /** Legacy Indonesian Android tag */
  if (t.startsWith('in')) return 'id';
  if (t.startsWith('ko')) return 'ko';
  return 'en';
}

export function appUiLangToTranslationTarget(lang: AppUiLang): string {
  return APP_UI_LANG_OPTIONS.find((o) => o.key === lang)?.translationTarget ?? 'en';
}

export function appUiLangLabel(lang: AppUiLang): string {
  return APP_UI_LANG_OPTIONS.find((o) => o.key === lang)?.label ?? 'English';
}
