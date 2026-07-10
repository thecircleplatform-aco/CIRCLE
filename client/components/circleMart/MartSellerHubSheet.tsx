import { CreditCard, Wallet } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { MART_FREE_LISTING_LIMIT, type MartSellerAccount, type MartSellerQuota } from '../../lib/circleMartCatalog';
import {
  completeMartSellerConnectDemoApi,
  fetchMartSellerAccountApi,
  fetchMartSellerQuotaApi,
  startMartSellerConnectApi,
} from '../../lib/martListingsApi';
import { ensureSession } from '../../lib/circleSession';

type Props = {
  visible: boolean;
  onClose: () => void;
  onUpgradeCreatorStudio?: () => void;
};

export default function MartSellerHubSheet({ visible, onClose, onUpgradeCreatorStudio }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [quota, setQuota] = useState<MartSellerQuota | null>(null);
  const [account, setAccount] = useState<MartSellerAccount | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const s = await ensureSession();
      const [q, a] = await Promise.all([
        fetchMartSellerQuotaApi(s.userId),
        fetchMartSellerAccountApi(s.userId),
      ]);
      setQuota(q);
      setAccount(a);
    } catch {
      setQuota(null);
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) void refresh();
  }, [visible, refresh]);

  const onConnectCard = useCallback(async () => {
    setBusy(true);
    try {
      const s = await ensureSession();
      const { onboardingUrl, message } = await startMartSellerConnectApi(s.userId);
      if (onboardingUrl.startsWith('http')) {
        await Linking.openURL(onboardingUrl);
      }
      const demo = await completeMartSellerConnectDemoApi(s.userId);
      setAccount(demo);
      Alert.alert(t('mart.seller.connectedTitle'), message || t('mart.seller.connectedBody'));
    } catch (e) {
      Alert.alert(t('mart.seller.connectError'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [t]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>{t('mart.seller.hubTitle')}</Text>
        <Text style={[styles.hint, { color: theme.textMuted }]}>{t('mart.seller.hubHint')}</Text>

        {loading ? (
          <ActivityIndicator color={theme.accent} style={{ marginVertical: 20 }} />
        ) : (
          <>
            <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
              <Wallet size={20} color={theme.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{t('mart.seller.listingsUsed')}</Text>
                <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                  {quota?.unlimited
                    ? t('mart.seller.unlimited')
                    : `${quota?.used ?? 0} / ${quota?.limit ?? MART_FREE_LISTING_LIMIT} ${t('mart.seller.freeTier')}`}
                </Text>
              </View>
            </View>

            <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.inputBg }]}>
              <CreditCard size={20} color={theme.accent} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{t('mart.seller.payouts')}</Text>
                <Text style={{ color: theme.textMuted, marginTop: 4 }}>
                  {account?.payoutsEnabled
                    ? `•••• ${account.cardLast4 || '4242'} (${account.cardBrand || 'card'})`
                    : t('mart.seller.noCard')}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 6 }}>
                  {t('mart.seller.zeroFee')}
                </Text>
              </View>
              <Pressable
                onPress={() => void onConnectCard()}
                disabled={busy}
                style={[styles.smallBtn, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}
              >
                <Text style={{ color: theme.accentFg, fontWeight: '700', fontSize: 12 }}>
                  {account?.payoutsEnabled ? t('mart.seller.updateCard') : t('mart.seller.connectCard')}
                </Text>
              </Pressable>
            </View>

            {quota?.upgradeRequired || (!quota?.unlimited && (quota?.used ?? 0) >= MART_FREE_LISTING_LIMIT) ? (
              <View style={[styles.upgradeBox, { borderColor: theme.accent, backgroundColor: theme.accentSoft }]}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{t('mart.seller.upgradeTitle')}</Text>
                <Text style={{ color: theme.textMuted, marginTop: 6, lineHeight: 18 }}>
                  {t('mart.seller.upgradeBody')}
                </Text>
                {onUpgradeCreatorStudio ? (
                  <Pressable
                    onPress={onUpgradeCreatorStudio}
                    style={[styles.upgradeBtn, { backgroundColor: theme.accent }]}
                  >
                    <Text style={{ color: theme.accentFg, fontWeight: '800' }}>
                      {t('mart.seller.upgradeCta')} — $10/mo
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </>
        )}

        <Pressable onPress={onClose} style={[styles.closeBtn, { borderColor: theme.border }]}>
          <Text style={{ color: theme.text }}>{t('settings.cancel')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    maxHeight: '85%',
  },
  title: { fontSize: 18, fontWeight: '800' },
  hint: { fontSize: 13, marginTop: 4, marginBottom: 12, lineHeight: 18 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
  upgradeBox: { padding: 14, borderRadius: 12, borderWidth: 1, marginTop: 6 },
  upgradeBtn: { marginTop: 12, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  closeBtn: {
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
});
