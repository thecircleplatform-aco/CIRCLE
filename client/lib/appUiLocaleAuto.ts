import type { AppUiLang } from './appUiLang';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import {
  inferAppUiLangFromDeviceAndRegion,
  loadAutoLocaleApplied,
  loadStoredAppUiLang,
  markAutoLocaleApplied,
  saveStoredAppUiLang,
} from './appUiLocaleStorage';

const ZH_COUNTRY_CODES = new Set(['CN', 'HK', 'MO', 'TW']);
const LOCALE_HINT_TIMEOUT_MS = 2500;

function countryImpliesChinese(country: string | null | undefined): boolean {
  const c = String(country || '')
    .trim()
    .toUpperCase();
  return ZH_COUNTRY_CODES.has(c);
}

async function fetchLocaleHintCountry(): Promise<string | null> {
  const primary = circleApiBaseUrl();
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer =
    controller != null
      ? setTimeout(() => controller.abort(), LOCALE_HINT_TIMEOUT_MS)
      : null;

  try {
    for (const base of bases) {
      if (!base) continue;
      try {
        const res = await fetch(`${base.replace(/\/$/, '')}/api/client/locale-hint`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller?.signal,
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { country?: string | null };
        const country =
          data?.country != null && String(data.country).trim()
            ? String(data.country).trim().toUpperCase()
            : null;
        if (country) return country;
      } catch {
        /* try next base */
      }
    }
  } finally {
    if (timer != null) clearTimeout(timer);
  }
  return null;
}

/** First-launch language: device tag/region, then server IP country. */
export async function resolveAutoAppUiLang(): Promise<AppUiLang> {
  const fromDevice = inferAppUiLangFromDeviceAndRegion();
  if (fromDevice !== 'en') return fromDevice;

  const country = await fetchLocaleHintCountry();
  if (countryImpliesChinese(country)) return 'zh';
  return 'en';
}

/**
 * Apply geo/device locale once when the user has not picked a language manually.
 */
export async function applyAutoAppUiLangIfNeeded(
  setLang: (next: AppUiLang) => Promise<void>
): Promise<AppUiLang | null> {
  const stored = await loadStoredAppUiLang();
  if (stored) return null;

  if (await loadAutoLocaleApplied()) return null;

  const lang = await resolveAutoAppUiLang();
  await setLang(lang);
  await saveStoredAppUiLang(lang);
  await markAutoLocaleApplied();
  return lang;
}
