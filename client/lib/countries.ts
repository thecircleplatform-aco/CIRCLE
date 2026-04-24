import type { ImageSourcePropType } from 'react-native';

export type CountryOption = {
  code: string;
  name: string;
};

const COUNTRY_FLAG_SOURCES: Record<string, ImageSourcePropType> = {
  US: require('../assets/flags/us.png'),
  CA: require('../assets/flags/ca.png'),
  GB: require('../assets/flags/gb.png'),
  AU: require('../assets/flags/au.png'),
  DE: require('../assets/flags/de.png'),
  FR: require('../assets/flags/fr.png'),
  IT: require('../assets/flags/it.png'),
  ES: require('../assets/flags/es.png'),
  NL: require('../assets/flags/nl.png'),
  SE: require('../assets/flags/se.png'),
  NO: require('../assets/flags/no.png'),
  DK: require('../assets/flags/dk.png'),
  FI: require('../assets/flags/fi.png'),
  PL: require('../assets/flags/pl.png'),
  PT: require('../assets/flags/pt.png'),
  IE: require('../assets/flags/ie.png'),
  CH: require('../assets/flags/ch.png'),
  AT: require('../assets/flags/at.png'),
  BE: require('../assets/flags/be.png'),
  CZ: require('../assets/flags/cz.png'),
  IN: require('../assets/flags/in.png'),
  LK: require('../assets/flags/lk.png'),
  PK: require('../assets/flags/pk.png'),
  BD: require('../assets/flags/bd.png'),
  CN: require('../assets/flags/cn.png'),
  JP: require('../assets/flags/jp.png'),
  KR: require('../assets/flags/kr.png'),
  ID: require('../assets/flags/id.png'),
  PH: require('../assets/flags/ph.png'),
  TH: require('../assets/flags/th.png'),
  VN: require('../assets/flags/vn.png'),
  MY: require('../assets/flags/my.png'),
  SG: require('../assets/flags/sg.png'),
  AE: require('../assets/flags/ae.png'),
  SA: require('../assets/flags/sa.png'),
  TR: require('../assets/flags/tr.png'),
  EG: require('../assets/flags/eg.png'),
  NG: require('../assets/flags/ng.png'),
  ZA: require('../assets/flags/za.png'),
  KE: require('../assets/flags/ke.png'),
  BR: require('../assets/flags/br.png'),
  AR: require('../assets/flags/ar.png'),
  CL: require('../assets/flags/cl.png'),
  CO: require('../assets/flags/co.png'),
  MX: require('../assets/flags/mx.png'),
  PE: require('../assets/flags/pe.png'),
  NZ: require('../assets/flags/nz.png'),
};

export function countryFlagSource(code: string): ImageSourcePropType | undefined {
  const key = String(code || '').trim().toUpperCase();
  return key ? COUNTRY_FLAG_SOURCES[key] : undefined;
}

/** Map registration `country` (display name or rare 2-letter code) to a bundled flag asset. */
export function countryFlagSourceFromStoredCountry(
  stored: string | null | undefined
): ImageSourcePropType | undefined {
  const raw = String(stored ?? '').trim();
  if (!raw) return undefined;
  if (/^[a-z]{2}$/i.test(raw)) {
    return countryFlagSource(raw.toUpperCase());
  }
  const hit = COUNTRY_OPTIONS.find((o) => o.name.trim().toLowerCase() === raw.toLowerCase());
  return hit ? countryFlagSource(hit.code) : undefined;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'AU', name: 'Australia' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'IT', name: 'Italy' },
  { code: 'ES', name: 'Spain' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'SE', name: 'Sweden' },
  { code: 'NO', name: 'Norway' },
  { code: 'DK', name: 'Denmark' },
  { code: 'FI', name: 'Finland' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'IE', name: 'Ireland' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'AT', name: 'Austria' },
  { code: 'BE', name: 'Belgium' },
  { code: 'CZ', name: 'Czech Republic' },
  { code: 'IN', name: 'India' },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'CN', name: 'China' },
  { code: 'JP', name: 'Japan' },
  { code: 'KR', name: 'South Korea' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'PH', name: 'Philippines' },
  { code: 'TH', name: 'Thailand' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'TR', name: 'Turkey' },
  { code: 'EG', name: 'Egypt' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'KE', name: 'Kenya' },
  { code: 'BR', name: 'Brazil' },
  { code: 'AR', name: 'Argentina' },
  { code: 'CL', name: 'Chile' },
  { code: 'CO', name: 'Colombia' },
  { code: 'MX', name: 'Mexico' },
  { code: 'PE', name: 'Peru' },
  { code: 'NZ', name: 'New Zealand' },
];

