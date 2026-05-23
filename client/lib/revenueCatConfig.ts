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

/** When false, never call Purchases.configure (avoids RevenueCat "Wrong API Key" fatal dialog on Fly APKs). */
export function revenueCatDisabled(): boolean {
  const extra = (Constants.expoConfig?.extra || {}) as Record<string, unknown>;
  if (extra.revenueCatDisabled === true) return true;
  const flag = (process.env.EXPO_PUBLIC_REVENUECAT_DISABLED || '').trim().toLowerCase();
  return flag === '1' || flag === 'true' || flag === 'yes';
}

/**
 * Whether the native SDK should initialize. Test keys crash embedded/release-style bundles;
 * use a production `goog_` / `appl_` key or set EXPO_PUBLIC_REVENUECAT_DISABLED=true for sideload APKs.
 */
export function revenueCatActive(): boolean {
  if (!revenueCatDisabled()) {
    const key = revenueCatApiKey();
    if (!key) return false;
    const isTestKey = /^test_/i.test(key);
    const devRuntime = typeof __DEV__ !== 'undefined' && __DEV__;
    const debugBuild = Constants.debugMode === true;
    if (isTestKey && !devRuntime && !debugBuild) return false;
    return true;
  }
  return false;
}

