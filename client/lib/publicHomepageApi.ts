import { circleApiBaseUrl } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type PublicHomepageLink = {
  label: string;
  url: string;
};

export type PublicHomepageContact = {
  type: string;
  label: string;
  value: string;
  url: string;
};

export type PublicHomepageContent = {
  title: string;
  subtitle: string;
  description: string;
  downloads: PublicHomepageLink[];
  contacts: PublicHomepageContact[];
};

const DEFAULT_CONTENT: PublicHomepageContent = {
  title: 'Circle',
  subtitle: 'One place to talk, share, and stay connected.',
  description:
    'Join communities, jump into voice rooms, and keep your closest circles together in one app.',
  downloads: [
    { label: 'Google Play', url: '#' },
    { label: 'App Store', url: '#' },
    { label: 'Direct APK', url: '#' },
    { label: 'Use on Web', url: '/login' },
  ],
  contacts: [
    {
      type: 'in_app',
      label: 'Circle app',
      value: 'You tab → Help → Admin contact',
      url: '#',
    },
    { type: 'whatsapp', label: 'WhatsApp', value: '+0000000000', url: '#' },
    { type: 'instagram', label: 'Instagram', value: '@circle', url: '#' },
    { type: 'x', label: 'X', value: '@circle', url: '#' },
    { type: 'discord', label: 'Discord', value: 'Circle Community', url: '#' },
  ],
};

function asNonEmptyString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed || fallback;
}

function normalizeLinks(value: unknown): PublicHomepageLink[] {
  if (!Array.isArray(value)) return DEFAULT_CONTENT.downloads;
  const out = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const label = asNonEmptyString((entry as { label?: unknown }).label, '');
      const url = asNonEmptyString((entry as { url?: unknown }).url, '');
      if (!label || !url) return null;
      return { label, url };
    })
    .filter(Boolean) as PublicHomepageLink[];
  return out.length > 0 ? out : DEFAULT_CONTENT.downloads;
}

function normalizeContacts(value: unknown): PublicHomepageContact[] {
  if (!Array.isArray(value)) return DEFAULT_CONTENT.contacts;
  const out = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const obj = entry as { type?: unknown; label?: unknown; value?: unknown; url?: unknown };
      const type = asNonEmptyString(obj.type, 'other');
      const label = asNonEmptyString(obj.label, '');
      const rawValue = asNonEmptyString(obj.value, '');
      const url = asNonEmptyString(obj.url, '');
      if (!label || !rawValue || !url) return null;
      return { type, label, value: rawValue, url };
    })
    .filter(Boolean) as PublicHomepageContact[];
  return out.length > 0 ? out : DEFAULT_CONTENT.contacts;
}

export async function fetchPublicHomepageContent(): Promise<PublicHomepageContent> {
  const api = circleApiBaseUrl();
  try {
    const res = await fetch(`${api}/api/public/homepage`);
    if (!res.ok) return DEFAULT_CONTENT;
    const json = await readJsonObjectSafe(res, 'public_homepage');
    return {
      title: asNonEmptyString(json.title, DEFAULT_CONTENT.title),
      subtitle: asNonEmptyString(json.subtitle, DEFAULT_CONTENT.subtitle),
      description: asNonEmptyString(json.description, DEFAULT_CONTENT.description),
      downloads: normalizeLinks(json.downloads),
      contacts: normalizeContacts(json.contacts),
    };
  } catch (error) {
    console.warn('[public homepage] using fallback content', error);
    return DEFAULT_CONTENT;
  }
}

export async function trackPublicHomepageEvent(
  eventName: 'public_homepage_signin_clicked' | 'public_homepage_signup_clicked' | 'public_homepage_download_clicked'
): Promise<void> {
  const api = circleApiBaseUrl();
  try {
    await fetch(`${api}/api/public/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventName, eventProps: { platform: 'web' } }),
    });
  } catch {
    // Best effort only.
  }
}
