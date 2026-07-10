import type { AdminDownloadLink, AdminPricingPlan, AdminTeamMember } from '../../../lib/adminApi';
import { DEFAULT_CREW_MEMBERS } from '../../../lib/circleCrewDefaults';

export const DEFAULT_WEB_TEAM_MEMBERS: AdminTeamMember[] = DEFAULT_CREW_MEMBERS;

export const DEFAULT_WEB_DOWNLOAD_LINKS: AdminDownloadLink[] = [
  {
    id: 'web',
    name: 'Web',
    detail: 'Use Circle in the browser with the same account—no install required.',
    actions: [{ label: 'Open web app', href: '/', variant: 'default' }],
  },
  {
    id: 'ios',
    name: 'iOS',
    detail: 'iPhone and iPad from the App Store, plus TestFlight for beta builds.',
    actions: [
      { label: 'Download on the App Store', href: '#', variant: 'default' },
      { label: 'Join on TestFlight', href: '#', variant: 'secondary' },
    ],
  },
  {
    id: 'android',
    name: 'Android',
    detail: 'Official release on Google Play with automatic updates.',
    actions: [{ label: 'Get it on Google Play', href: '#', variant: 'default' }],
  },
  {
    id: 'windows',
    name: 'Windows',
    detail: 'Desktop build for Windows 10 and later.',
    actions: [{ label: 'Download for Windows', href: '#', variant: 'default' }],
  },
  {
    id: 'macos',
    name: 'macOS',
    detail: 'Apple silicon and Intel builds for macOS.',
    actions: [{ label: 'Download for Mac', href: '#', variant: 'default' }],
  },
  {
    id: 'apk',
    name: 'Direct APK',
    detail: 'Manual APK for direct distribution.',
    actions: [{ label: 'Download APK', href: '#', variant: 'default' }],
  },
];

export const DEFAULT_WEB_PRICING_PLANS: AdminPricingPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    priceText: 'LKR 0',
    periodText: 'Free',
    description: 'Core access for small communities getting started.',
    ctaLabel: 'Start free',
    ctaUrl: '/signup',
    comingSoon: false,
    comingSoonBadge: 'Coming Soon',
  },
  {
    id: 'pro',
    name: 'Pro',
    priceText: 'LKR 2,900',
    periodText: '/month',
    description: 'Advanced moderation, analytics, and expanded room limits.',
    ctaLabel: 'Upgrade to Pro',
    ctaUrl: '/pricing',
    comingSoon: false,
    comingSoonBadge: 'Coming Soon',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    priceText: 'Contact sales',
    periodText: '',
    description: 'Custom compliance, admin support, and dedicated onboarding.',
    ctaLabel: 'Contact sales',
    ctaUrl: '/contact',
    comingSoon: true,
    comingSoonBadge: 'Coming Soon',
  },
];

export const DEFAULT_WEB_BLOG_CATEGORY = 'company';

export const WEB_BLOG_CATEGORIES: { id: string; label: string }[] = [
  { id: 'company', label: 'Company' },
  { id: 'release-notes', label: 'Release notes' },
  { id: 'product', label: 'Product' },
  { id: 'security', label: 'Security' },
  { id: 'engineering', label: 'Engineering' },
];

export const CIRCLE_PUBLIC_SITE_ORIGIN = 'https://home.thecircleplatform.org';
