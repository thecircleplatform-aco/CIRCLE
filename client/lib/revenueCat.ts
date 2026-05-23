import { Platform } from 'react-native';
import type { CustomerInfo, PurchasesOffering } from 'react-native-purchases';

import {
  CIRCLE_PRO_ENTITLEMENT_ID,
  CIRCLE_PRO_PRODUCT_IDS,
  revenueCatActive,
  revenueCatApiKey,
} from './revenueCatConfig';

let configured = false;
let configuredUserId: string | null = null;
let infoListenerDisposer: (() => void) | null = null;
let purchasesRuntime: Promise<{
  Purchases: any;
  LOG_LEVEL: { DEBUG: unknown; WARN: unknown };
  RevenueCatUI: any;
}> | null = null;

export function revenueCatSupported(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export function revenueCatEnabled(): boolean {
  return revenueCatSupported() && revenueCatActive();
}

async function loadRevenueCatRuntime() {
  if (!revenueCatSupported()) {
    throw new Error('RevenueCat SDK is only supported on iOS and Android.');
  }
  if (!purchasesRuntime) {
    purchasesRuntime = Promise.all([import('react-native-purchases'), import('react-native-purchases-ui')]).then(
      ([purchases, purchasesUi]) => ({
        Purchases: purchases.default,
        LOG_LEVEL: purchases.LOG_LEVEL,
        RevenueCatUI: purchasesUi.default,
      })
    );
  }
  return purchasesRuntime;
}

function readableRcError(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  const msg = String(e || '').trim();
  return msg || 'RevenueCat request failed';
}

export async function configureRevenueCat(appUserId: string | null): Promise<void> {
  if (!revenueCatEnabled()) return;
  const apiKey = revenueCatApiKey();
  if (!apiKey) throw new Error('RevenueCat API key missing.');

  if (!configured) {
    const { Purchases, LOG_LEVEL } = await loadRevenueCatRuntime();
    Purchases.setLogLevel(__DEV__ && Platform.OS === 'ios' ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
    await Purchases.configure({ apiKey, appUserID: appUserId || undefined });
    configured = true;
    configuredUserId = appUserId || null;
    return;
  }

  const next = appUserId || null;
  if (configuredUserId === next) return;
  const { Purchases } = await loadRevenueCatRuntime();
  if (next) {
    await Purchases.logIn(next);
  } else {
    await Purchases.logOut();
  }
  configuredUserId = next;
}

export async function getRevenueCatCustomerInfo(): Promise<CustomerInfo | null> {
  if (!revenueCatEnabled()) return null;
  if (!configured) await configureRevenueCat(null);
  const { Purchases } = await loadRevenueCatRuntime();
  return Purchases.getCustomerInfo();
}

export function hasCircleProEntitlement(info: CustomerInfo | null | undefined): boolean {
  if (!info) return false;
  return Boolean(info.entitlements.active[CIRCLE_PRO_ENTITLEMENT_ID]);
}

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (!revenueCatEnabled()) return null;
  if (!configured) await configureRevenueCat(null);
  const { Purchases } = await loadRevenueCatRuntime();
  const offerings = await Purchases.getOfferings();
  return offerings.current ?? null;
}

export async function purchaseCircleProProduct(
  productId: keyof typeof CIRCLE_PRO_PRODUCT_IDS
): Promise<CustomerInfo | null> {
  if (!revenueCatEnabled()) throw new Error('Subscriptions are only available on iOS and Android.');
  const offering = await getCurrentOffering();
  if (!offering) throw new Error('No active RevenueCat offering configured.');
  const targetStoreId = CIRCLE_PRO_PRODUCT_IDS[productId];
  const pack = offering.availablePackages.find((p) => p.storeProduct.identifier === targetStoreId);
  if (!pack) throw new Error(`Product "${targetStoreId}" is missing from current offering.`);
  const { Purchases } = await loadRevenueCatRuntime();
  const out = await Purchases.purchasePackage(pack);
  return out.customerInfo;
}

export async function restoreRevenueCatPurchases(): Promise<CustomerInfo | null> {
  if (!revenueCatEnabled()) throw new Error('Restore is only available on iOS and Android.');
  if (!configured) await configureRevenueCat(null);
  const { Purchases } = await loadRevenueCatRuntime();
  return Purchases.restorePurchases();
}

export async function presentCircleProPaywall(): Promise<'purchased' | 'restored' | 'cancelled' | 'error' | 'not_supported'> {
  if (!revenueCatEnabled()) return 'not_supported';
  if (!configured) await configureRevenueCat(null);
  const { RevenueCatUI } = await loadRevenueCatRuntime();
  try {
    const result = await RevenueCatUI.presentPaywallIfNeeded({
      requiredEntitlementIdentifier: CIRCLE_PRO_ENTITLEMENT_ID,
    });
    if (!result) return 'cancelled';
    // SDK result enum compatibility across versions
    const rs = String((result as { result?: unknown }).result || result).toUpperCase();
    if (rs.includes('PURCHASED')) return 'purchased';
    if (rs.includes('RESTORED')) return 'restored';
    if (rs.includes('CANCEL')) return 'cancelled';
    if (rs.includes('ERROR')) return 'error';
    return 'cancelled';
  } catch {
    try {
      await RevenueCatUI.presentPaywall();
      return 'cancelled';
    } catch {
      return 'error';
    }
  }
}

export async function presentRevenueCatCustomerCenter(): Promise<void> {
  if (!revenueCatEnabled()) throw new Error('Customer Center is only available on iOS and Android.');
  if (!configured) await configureRevenueCat(null);
  const { RevenueCatUI } = await loadRevenueCatRuntime();
  await RevenueCatUI.presentCustomerCenter();
}

export function subscribeRevenueCatCustomerInfo(handler: (info: CustomerInfo) => void): () => void {
  if (!revenueCatEnabled()) return () => {};
  let active = true;
  void loadRevenueCatRuntime().then(({ Purchases }) => {
    if (!active) return;
    if (infoListenerDisposer) infoListenerDisposer();
    Purchases.addCustomerInfoUpdateListener(handler);
    infoListenerDisposer = () => {
      Purchases.removeCustomerInfoUpdateListener(handler);
      infoListenerDisposer = null;
    };
  });
  return () => {
    active = false;
    if (infoListenerDisposer) infoListenerDisposer();
  };
}

export function mapRevenueCatError(e: unknown): string {
  return readableRcError(e);
}

