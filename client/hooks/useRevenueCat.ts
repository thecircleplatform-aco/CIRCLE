import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CustomerInfo } from 'react-native-purchases';

import {
  configureRevenueCat,
  getCurrentOffering,
  getRevenueCatCustomerInfo,
  hasCircleProEntitlement,
  mapRevenueCatError,
  presentCircleProPaywall,
  presentRevenueCatCustomerCenter,
  purchaseCircleProProduct,
  restoreRevenueCatPurchases,
  revenueCatSupported,
  subscribeRevenueCatCustomerInfo,
} from '../lib/revenueCat';

export function useRevenueCat(appUserId: string | null) {
  const [supported] = useState(() => revenueCatSupported());
  const [loading, setLoading] = useState(false);
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [hasCirclePro, setHasCirclePro] = useState(false);
  const [offeringReady, setOfferingReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supported) return;
    setLoading(true);
    setError(null);
    try {
      await configureRevenueCat(appUserId);
      const [info, currentOffering] = await Promise.all([getRevenueCatCustomerInfo(), getCurrentOffering()]);
      setCustomerInfo(info);
      setHasCirclePro(hasCircleProEntitlement(info));
      setOfferingReady(Boolean(currentOffering));
    } catch (e) {
      setError(mapRevenueCatError(e));
    } finally {
      setLoading(false);
    }
  }, [appUserId, supported]);

  useEffect(() => {
    if (!supported) return;
    void refresh();
    return subscribeRevenueCatCustomerInfo((info) => {
      setCustomerInfo(info);
      setHasCirclePro(hasCircleProEntitlement(info));
    });
  }, [refresh, supported]);

  const presentPaywall = useCallback(async () => {
    if (!supported) return 'not_supported' as const;
    setError(null);
    try {
      const result = await presentCircleProPaywall();
      if (result === 'purchased' || result === 'restored') {
        const info = await getRevenueCatCustomerInfo();
        setCustomerInfo(info);
        setHasCirclePro(hasCircleProEntitlement(info));
      }
      return result;
    } catch (e) {
      setError(mapRevenueCatError(e));
      return 'error' as const;
    }
  }, [supported]);

  const purchaseProduct = useCallback(
    async (productId: 'yearly' | 'monthly' | 'weekly') => {
      if (!supported) throw new Error('Subscriptions are only available on iOS and Android.');
      setError(null);
      const info = await purchaseCircleProProduct(productId);
      setCustomerInfo(info);
      setHasCirclePro(hasCircleProEntitlement(info));
      return info;
    },
    [supported]
  );

  const restore = useCallback(async () => {
    if (!supported) throw new Error('Restore is only available on iOS and Android.');
    setError(null);
    const info = await restoreRevenueCatPurchases();
    setCustomerInfo(info);
    setHasCirclePro(hasCircleProEntitlement(info));
    return info;
  }, [supported]);

  const openCustomerCenter = useCallback(async () => {
    if (!supported) throw new Error('Customer Center is only available on iOS and Android.');
    setError(null);
    await presentRevenueCatCustomerCenter();
  }, [supported]);

  return useMemo(
    () => ({
      supported,
      loading,
      error,
      customerInfo,
      hasCirclePro,
      offeringReady,
      refresh,
      presentPaywall,
      purchaseProduct,
      restore,
      openCustomerCenter,
    }),
    [
      supported,
      loading,
      error,
      customerInfo,
      hasCirclePro,
      offeringReady,
      refresh,
      presentPaywall,
      purchaseProduct,
      restore,
      openCustomerCenter,
    ]
  );
}

