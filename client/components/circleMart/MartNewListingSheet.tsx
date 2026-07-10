import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAuthStore } from '../../hooks/useAuthStore';
import { MART_DEPT_ORDER, MART_FREE_LISTING_LIMIT, type MartListingType, type MartSellerQuota } from '../../lib/circleMartCatalog';
import { createMartListingApi, fetchMartSellerQuotaApi } from '../../lib/martListingsApi';

const SELL_TYPES = MART_DEPT_ORDER.filter((t) => t !== 'all') as MartListingType[];

type Props = {
  visible: boolean;
  onClose: () => void;
  onCreated?: () => void;
  onUpgrade?: () => void;
};

export default function MartNewListingSheet({ visible, onClose, onCreated, onUpgrade }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { session } = useAuthStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [deliveryNote, setDeliveryNote] = useState('');
  const [price, setPrice] = useState('');
  const [type, setType] = useState<MartListingType>('apps');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [quota, setQuota] = useState<MartSellerQuota | null>(null);

  useEffect(() => {
    if (!visible || !session?.userId) return;
    void fetchMartSellerQuotaApi(session.userId)
      .then(setQuota)
      .catch(() => setQuota(null));
  }, [visible, session?.userId]);

  const reset = useCallback(() => {
    setTitle('');
    setDescription('');
    setMediaUrl('');
    setExternalLink('');
    setDeliveryNote('');
    setPrice('');
    setType('apps');
    setErr(null);
  }, []);

  const onSubmit = useCallback(async () => {
    const uid = session?.userId?.trim();
    if (!uid) {
      setErr(t('mart.sell.signIn'));
      return;
    }
    if (quota && !quota.canCreateMore) {
      Alert.alert(t('mart.seller.upgradeTitle'), t('mart.seller.upgradeBody'), [
        { text: t('settings.cancel'), style: 'cancel' },
        onUpgrade ? { text: t('mart.seller.upgradeCta'), onPress: onUpgrade } : { text: 'OK' },
      ]);
      return;
    }
    const trimmed = title.trim();
    if (!trimmed) {
      setErr(t('mart.sell.titleRequired'));
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const priceNum = price.trim() ? Number(price) : undefined;
      await createMartListingApi(uid, {
        title: trimmed,
        description: description.trim(),
        mediaUrl: mediaUrl.trim(),
        externalLink: externalLink.trim() || undefined,
        deliveryNote: deliveryNote.trim() || undefined,
        type,
        price: Number.isFinite(priceNum) ? priceNum : undefined,
      });
      reset();
      onCreated?.();
      onClose();
      Alert.alert(t('mart.sell.submittedTitle'), t('mart.sell.submittedBody'));
    } catch (e) {
      if (e instanceof Error && e.message === 'listing_limit') {
        const q = (e as Error & { quota?: MartSellerQuota }).quota;
        setQuota(q ?? null);
        setErr(t('mart.seller.upgradeBody'));
      } else {
        setErr(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  }, [session?.userId, quota, title, description, mediaUrl, externalLink, deliveryNote, price, type, reset, onCreated, onClose, onUpgrade, t]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>{t('mart.sell.title')}</Text>
        <Text style={[styles.hint, { color: theme.textMuted }]}>{t('mart.sell.hint')}</Text>
        {quota && !quota.unlimited ? (
          <Text style={[styles.quota, { color: theme.textMuted }]}>
            {quota.used} / {quota.limit ?? MART_FREE_LISTING_LIMIT} {t('mart.seller.freeTier')}
          </Text>
        ) : null}
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldTitle')}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t('mart.sell.fieldTitlePh')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldDesc')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            placeholder={t('mart.sell.fieldDescPh')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, styles.inputMulti, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldLink')}</Text>
          <TextInput
            value={mediaUrl}
            onChangeText={setMediaUrl}
            autoCapitalize="none"
            placeholder="https:// (cover image)"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldExternal')}</Text>
          <TextInput
            value={externalLink}
            onChangeText={setExternalLink}
            autoCapitalize="none"
            placeholder="https:// (demo, download, or portfolio)"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldDelivery')}</Text>
          <TextInput
            value={deliveryNote}
            onChangeText={setDeliveryNote}
            placeholder={t('mart.sell.fieldDeliveryPh')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, styles.inputMulti, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldPrice')}</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            placeholder={t('mart.sell.fieldPricePh')}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
          />
          <Text style={[styles.label, { color: theme.textSecondary }]}>{t('mart.sell.fieldType')}</Text>
          <View style={styles.chips}>
            {SELL_TYPES.map((id) => {
              const active = type === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setType(id)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? theme.accent : theme.border,
                      backgroundColor: active ? theme.accentSoft : theme.inputBg,
                    },
                  ]}
                >
                  <Text style={{ color: active ? theme.accent : theme.textMuted, fontSize: 12, fontWeight: '600' }}>
                    {t(`mart.chip.${id}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {err ? <Text style={[styles.err, { color: theme.errorText }]}>{err}</Text> : null}
        </ScrollView>
        <View style={styles.actions}>
          <Pressable onPress={onClose} style={[styles.btnGhost, { borderColor: theme.border }]}>
            <Text style={{ color: theme.text }}>{t('settings.cancel')}</Text>
          </Pressable>
          <Pressable
            onPress={() => void onSubmit()}
            disabled={busy}
            style={[styles.btnPrimary, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}
          >
            {busy ? (
              <ActivityIndicator color={theme.accentFg} />
            ) : (
              <Text style={{ color: theme.accentFg, fontWeight: '700' }}>{t('mart.sell.publish')}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  title: { fontSize: 18, fontWeight: '800' },
  hint: { fontSize: 13, marginTop: 4, marginBottom: 8, lineHeight: 18 },
  quota: { fontSize: 12, marginBottom: 8, fontWeight: '600' },
  scroll: { maxHeight: 460 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 8 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  inputMulti: { minHeight: 72, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
  err: { marginTop: 10, fontSize: 13 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btnGhost: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnPrimary: {
    flex: 1.4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
});
