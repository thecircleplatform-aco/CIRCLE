export type CircleStatusFeatureId = 'plus' | 'stars' | 'teams' | 'gift';

export type CircleStatusSnapshot = {
  revenueCatSupported: boolean;
  revenueCatLoading: boolean;
  hasCirclePro: boolean;
  offeringReady: boolean;
};

const DEFAULT_SNAPSHOT: CircleStatusSnapshot = {
  revenueCatSupported: false,
  revenueCatLoading: false,
  hasCirclePro: false,
  offeringReady: false,
};

export function resolveStatusSnapshot(input?: CircleStatusSnapshot | null): CircleStatusSnapshot {
  if (!input) return { ...DEFAULT_SNAPSHOT };
  return { ...DEFAULT_SNAPSHOT, ...input };
}

export function circlePlusAvailability(snapshot: CircleStatusSnapshot): { key: string; tone: 'ok' | 'warn' | 'muted' } {
  const s = resolveStatusSnapshot(snapshot);
  if (s.revenueCatLoading) return { key: 'pref.statusAvail.plusChecking', tone: 'muted' };
  if (!s.revenueCatSupported) return { key: 'pref.statusAvail.plusMobileOnly', tone: 'warn' };
  if (s.hasCirclePro) return { key: 'pref.statusAvail.plusSubscribed', tone: 'ok' };
  if (s.offeringReady) return { key: 'pref.statusAvail.plusNotSubscribed', tone: 'muted' };
  return { key: 'pref.statusAvail.plusOfferingPending', tone: 'warn' };
}

export function securityKeyForFeature(id: CircleStatusFeatureId): string {
  switch (id) {
    case 'plus':
      return 'pref.statusSec.plus';
    case 'stars':
      return 'pref.statusSec.stars';
    case 'teams':
      return 'pref.statusSec.teams';
    case 'gift':
      return 'pref.statusSec.gift';
  }
}

export function availabilityKeyForFeature(id: CircleStatusFeatureId, snapshot: CircleStatusSnapshot): string {
  if (id === 'plus') return circlePlusAvailability(snapshot).key;
  if (id === 'stars') return 'pref.statusAvail.stars';
  if (id === 'teams') return 'pref.statusAvail.teams';
  return 'pref.statusAvail.gift';
}

/** i18n keys for the status detail screen (resolved with `t()`). */
export const STATUS_DETAIL_KEYS: Record<CircleStatusFeatureId, { lead: string; bullets: string[]; footer: string }> = {
  plus: {
    lead: 'pref.statusCopy.plus.lead',
    bullets: ['pref.statusCopy.plus.b0', 'pref.statusCopy.plus.b1', 'pref.statusCopy.plus.b2'],
    footer: 'pref.statusCopy.plus.footer',
  },
  stars: {
    lead: 'pref.statusCopy.stars.lead',
    bullets: ['pref.statusCopy.stars.b0', 'pref.statusCopy.stars.b1'],
    footer: 'pref.statusCopy.stars.footer',
  },
  teams: {
    lead: 'pref.statusCopy.teams.lead',
    bullets: ['pref.statusCopy.teams.b0', 'pref.statusCopy.teams.b1'],
    footer: 'pref.statusCopy.teams.footer',
  },
  gift: {
    lead: 'pref.statusCopy.gift.lead',
    bullets: ['pref.statusCopy.gift.b0', 'pref.statusCopy.gift.b1'],
    footer: 'pref.statusCopy.gift.footer',
  },
};
