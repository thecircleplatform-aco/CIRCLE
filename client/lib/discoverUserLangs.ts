import type { DiscoverableDmUser } from './circleSpacesApi';

export type DiscoverUserLangPair = {
  native: string | null;
  learning: string | null;
};

/** Resolve native / learning language codes for discover cards. */
export function resolveDiscoverUserLangs(user: DiscoverableDmUser): DiscoverUserLangPair {
  const nativeRaw = user.nativeLang?.trim() || user.translationLang?.trim() || '';
  const native = nativeRaw ? nativeRaw.toLowerCase().slice(0, 12) : null;

  let learning = user.learningLang?.trim().toLowerCase().slice(0, 12) || null;
  if (!learning && user.profileLanguages?.trim()) {
    const tokens = user.profileLanguages
      .split(/[,;\n|/]+/)
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2 && s.length <= 12);
    for (const tok of tokens) {
      if (native && tok === native) continue;
      learning = tok;
      break;
    }
  }

  return { native, learning };
}

export function formatLangCode(code: string | null | undefined): string {
  const c = String(code || '').trim();
  return c ? c.toUpperCase() : '';
}

export function genderChipLabel(gender?: string): string | null {
  const g = String(gender || '').trim().toLowerCase();
  if (g === 'female') return 'F';
  if (g === 'male') return 'M';
  return null;
}

export function formatAgeGenderChip(age?: number | null, gender?: string): string | null {
  const parts: string[] = [];
  if (age != null && Number.isFinite(age) && age >= 13 && age <= 120) {
    parts.push(String(Math.floor(age)));
  }
  const g = genderChipLabel(gender);
  if (g) parts.push(g);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Human-readable language name (e.g. `en` → English). */
export function formatLangDisplayName(code: string | null | undefined, locale = 'en'): string {
  const c = String(code || '').trim().toLowerCase();
  if (!c) return '';
  try {
    const dn = new Intl.DisplayNames([locale], { type: 'language' });
    const name = dn.of(c);
    if (name && name.toLowerCase() !== c) return name;
  } catch {
    /* Intl unavailable */
  }
  return formatLangCode(c);
}

export function shouldShowLangSubtitle(pair: DiscoverUserLangPair): boolean {
  return Boolean(pair.native?.trim() || pair.learning?.trim());
}

export function formatLangPairSubtitle(
  pair: DiscoverUserLangPair,
  t: (key: string) => string,
  locale = 'en'
): string | null {
  if (!shouldShowLangSubtitle(pair)) return null;
  const nativeName = pair.native ? formatLangDisplayName(pair.native, locale) : '';
  const learningName = pair.learning ? formatLangDisplayName(pair.learning, locale) : '';
  if (nativeName && learningName) {
    return t('discoverUsers.langPair.subtitle')
      .replace('{native}', nativeName)
      .replace('{learning}', learningName);
  }
  if (nativeName) {
    return t('discoverUsers.langPair.speaks').replace('{lang}', nativeName);
  }
  if (learningName) {
    return t('discoverUsers.langPair.learningOnly').replace('{lang}', learningName);
  }
  return null;
}

/** One-line card subtitle: languages, then bio, then first interest. */
export function resolveDiscoverPersonSubtitle(
  user: DiscoverableDmUser,
  t: (key: string) => string,
  locale = 'en'
): string | null {
  const langLine = formatLangPairSubtitle(resolveDiscoverUserLangs(user), t, locale);
  if (langLine) return langLine;
  const bio = user.bio?.trim();
  if (bio) return bio.length > 72 ? `${bio.slice(0, 69)}…` : bio;
  const interests = user.interests;
  if (Array.isArray(interests) && interests.length > 0) {
    const interest = String(interests[0] || '').trim();
    if (interest) return interest.charAt(0).toUpperCase() + interest.slice(1);
  }
  return null;
}
