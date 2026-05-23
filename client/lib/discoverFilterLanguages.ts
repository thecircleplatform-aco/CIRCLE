export type DiscoverFilterLanguageOption = {
  code: string;
  label: string;
  native?: string;
};

/** Languages available in Explore people filters (API `language` query). */
export const DISCOVER_FILTER_LANGUAGES: DiscoverFilterLanguageOption[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'nl', label: 'Dutch', native: 'Nederlands' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'ko', label: 'Korean', native: '한국어' },
  { code: 'id', label: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ru', label: 'Russian', native: 'Русский' },
  { code: 'tr', label: 'Turkish', native: 'Türkçe' },
  { code: 'vi', label: 'Vietnamese', native: 'Tiếng Việt' },
];

export function discoverFilterLanguageLabel(code: string, anyLabel: string): string {
  const norm = code.trim().toLowerCase();
  if (!norm) return anyLabel;
  const hit = DISCOVER_FILTER_LANGUAGES.find((o) => o.code === norm);
  return hit?.label ?? norm.toUpperCase();
}
