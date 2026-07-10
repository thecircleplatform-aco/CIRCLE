import { useCallback, useEffect, useState } from 'react';
import { fetchMyFeatureLicenses, entitlementsFromLicenses } from '../services/entitlements';
import type { Entitlement } from '../types';

export function useEntitlements(userId: string | null | undefined) {
  const [entitlements, setEntitlements] = useState<Entitlement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setEntitlements([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const licenses = await fetchMyFeatureLicenses();
      setEntitlements(entitlementsFromLicenses(userId, licenses));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setEntitlements([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const hasFeature = useCallback(
    (featureId: string) =>
      entitlements.some((e) => e.featureIds.includes(featureId) && !e.revokedAt),
    [entitlements]
  );

  return { entitlements, loading, error, refresh, hasFeature };
}
