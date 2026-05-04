import Constants from 'expo-constants';

export const CIRCLE_PRO_ENTITLEMENT_ID = 'Circle Pro';
export const CIRCLE_PRO_PRODUCT_IDS = {
  yearly: 'yearly',
  monthly: 'monthly',
  weekly: 'weekly',
} as const;

function readExtraValue(key: string): string {
  const extra = (Constants.expoConfig?.extra || {}) as Record<string, unknown>;
  const v = extra[key];
  return typeof v === 'string' ? v.trim() : '';
}

export function revenueCatApiKey(): string {
  return (
    process.env.EXPO_PUBLIC_REVENUECAT_API_KEY?.trim() ||
    readExtraValue('revenueCatApiKey') ||
    'test_ZylgyQgmlbYLmdLIHBvoUugsTzJ'
  );
}

