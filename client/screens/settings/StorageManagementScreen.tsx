import { ArrowLeft, Check, Download, HardDrive, ImageOff, Mic, Trash2 } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SegmentTabs } from '../../components/SegmentTabs';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { ensureSession, setMemoryAccessToken } from '../../lib/circleSession';
import type { ShellTheme } from '../../lib/shellTheme';
import { saveRemoteMediaItemsToDevice } from '../../lib/saveRemoteMediaToDevice';
import {
  bulkPermanentlyDeleteSentMedia,
  clearAppCacheData,
  fetchSentMedia,
  type SentMediaItem,
} from '../../lib/storageManagerApi';

type MediaKind = 'image' | 'video' | 'voice';

/** RN Web's multi-button `Alert` is unreliable; use `window.confirm` on web. */
function confirmStorageDialog(
  title: string,
  message: string,
  okLabel: string,
  cancelLabel: string,
  destructive: boolean
): Promise<boolean> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      {
        text: okLabel,
        style: destructive ? 'destructive' : 'default',
        onPress: () => resolve(true),
      },
    ]);
  });
}

/** After async work, web `Alert.alert` often never appears; use `window.alert` there. */
function alertStorageOutcome(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

function chunkRows<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

type Props = {
  userId: string;
  onBack: () => void;
  /** Called after deletes so parent strips (e.g. profile) can refresh. */
  onRemoteMediaDeleted?: () => void;
};

function SentMediaThumb({
  displayUri,
  theme,
}: {
  displayUri: string;
  theme: ShellTheme;
}) {
  const [failed, setFailed] = useState(false);
  if (!displayUri.trim() || failed) {
    return (
      <View
        style={[
          styles.thumb,
          styles.thumbFallback,
          { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 },
        ]}
      >
        <ImageOff size={22} color={theme.textMuted} strokeWidth={2} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: displayUri }}
      style={[styles.thumb, { borderColor: theme.borderSubtle }]}
      resizeMode="cover"
      onError={() => setFailed(true)}
    />
  );
}

function cardShadowStyle(mode: 'light' | 'dark') {
  if (mode === 'dark') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.05)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
        elevation: 2,
      };
}

export default function StorageManagementScreen({ userId, onBack, onRemoteMediaDeleted }: Props) {
  const { theme, mode } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();

  const [mediaKind, setMediaKind] = useState<MediaKind>('image');
  const [items, setItems] = useState<SentMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, true>>({});
  const [clearingCache, setClearingCache] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const selectedIds = useMemo(() => Object.keys(selected), [selected]);
  const nSelected = selectedIds.length;

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await ensureSession();
      setMemoryAccessToken(s.accessToken ?? null);
      setItems(await fetchSentMedia(userId, mediaKind));
    } catch (e) {
      setError(humanizeCircleFetchError(e, t));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [userId, mediaKind, t]);

  useEffect(() => {
    setSelected({});
    void loadList();
  }, [loadList]);

  /** Drop selection for rows that disappeared (e.g. after refresh) so the bulk bar cannot show a false count. */
  useEffect(() => {
    setSelected((prev) => {
      const ids = new Set(items.map((i) => i.messageId));
      const next: Record<string, true> = {};
      for (const k of Object.keys(prev)) {
        if (ids.has(k)) next[k] = true;
      }
      const prevKeys = Object.keys(prev).sort().join(',');
      const nextKeys = Object.keys(next).sort().join(',');
      if (prevKeys === nextKeys) return prev;
      return next;
    });
  }, [items]);

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }, []);

  const allSelected = items.length > 0 && items.every((it) => selected[it.messageId]);

  const selectAllToggle = useCallback(() => {
    if (allSelected) {
      setSelected({});
      return;
    }
    const next: Record<string, true> = {};
    for (const it of items) next[it.messageId] = true;
    setSelected(next);
  }, [allSelected, items]);

  const clearLocalCache = useCallback(() => {
    if (clearingCache) return;
    Alert.alert(t('settings.clearCacheConfirmTitle'), t('settings.clearCacheConfirmBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.clearCacheAction'),
        style: 'destructive',
        onPress: () => {
          setClearingCache(true);
          void clearAppCacheData()
            .then(() => Alert.alert(t('settings.cacheClearedTitle'), t('settings.cacheClearedBody')))
            .catch((e) => Alert.alert(t('settings.storage'), e instanceof Error ? e.message : String(e)))
            .finally(() => setClearingCache(false));
        },
      },
    ]);
  }, [clearingCache, t]);

  const onBulkSave = useCallback(() => {
    if (!nSelected || bulkBusy) return;
    void (async () => {
      const chosen = items.filter((it) => selected[it.messageId]);
      const payload = chosen.map((it) => ({
        url: it.mediaUrl,
        messageId: it.messageId,
        kind: it.kind as 'image' | 'video' | 'voice',
      }));
      const ok = await confirmStorageDialog(
        t('storage.bulkSaveTitle'),
        t('storage.bulkSaveBody').replace(/\{n\}/g, String(nSelected)),
        t('storage.bulkSave'),
        t('settings.cancel'),
        false
      );
      if (!ok) return;
      setBulkBusy(true);
      try {
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const { saved, failed } = await saveRemoteMediaItemsToDevice(payload, userId);
        alertStorageOutcome(
          t('storage.bulkSaveDoneTitle'),
          t('storage.bulkSaveDoneBody').replace(/\{saved\}/g, String(saved)).replace(/\{failed\}/g, String(failed))
        );
        setSelected({});
      } catch (e) {
        alertStorageOutcome(t('settings.storage'), e instanceof Error ? e.message : String(e));
      } finally {
        setBulkBusy(false);
      }
    })();
  }, [bulkBusy, items, nSelected, selected, t, userId]);

  const onBulkDelete = useCallback(() => {
    if (!nSelected || bulkBusy) return;
    const idsSnapshot = [...selectedIds];
    const title = t('storage.bulkDeleteTitle');
    const body = t('storage.bulkDeleteBody').replace(/\{n\}/g, String(idsSnapshot.length));

    const run = async () => {
      setBulkBusy(true);
      try {
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const { deleted, errors } = await bulkPermanentlyDeleteSentMedia(userId, idsSnapshot);
        const gone = new Set(deleted.map((id) => String(id)));
        setItems((prev) => prev.filter((it) => !gone.has(String(it.messageId))));
        setSelected({});
        onRemoteMediaDeleted?.();
        const msg =
          errors.length === 0
            ? t('storage.bulkDeleteDoneOk').replace(/\{n\}/g, String(deleted.length))
            : t('storage.bulkDeleteDonePartial')
                .replace(/\{n\}/g, String(deleted.length))
                .replace(/\{e\}/g, String(errors.length));
        alertStorageOutcome(t('storage.bulkDeleteDoneTitle'), msg);
      } catch (e) {
        alertStorageOutcome(t('settings.storage'), e instanceof Error ? e.message : String(e));
      } finally {
        setBulkBusy(false);
      }
    };

    /** Web: confirm synchronously in the press handler so the browser does not block the dialog. */
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm(`${title}\n\n${body}`)) return;
      void run();
      return;
    }

    void (async () => {
      const ok = await confirmStorageDialog(
        title,
        body,
        t('settings.deletePermanently'),
        t('settings.cancel'),
        true
      );
      if (!ok) return;
      await run();
    })();
  }, [bulkBusy, nSelected, onRemoteMediaDeleted, selectedIds, t, userId]);

  const cardShell = useMemo(
    () => [
      styles.cardShell,
      {
        backgroundColor: theme.surface,
        borderColor: theme.borderSubtle,
        borderWidth: StyleSheet.hairlineWidth,
      },
      cardShadowStyle(mode),
    ],
    [mode, theme.borderSubtle, theme.surface]
  );

  const renderTile = useCallback(
    ({ item }: { item: SentMediaItem }) => {
      const isOn = Boolean(selected[item.messageId]);
      const showMic = item.kind === 'voice' && !item.thumbnailUrl;
      const displayUri =
        resolveAbsoluteCircleMediaUrl(item.thumbnailUrl || item.mediaUrl) ??
        String(item.thumbnailUrl || item.mediaUrl || '').trim();
      return (
        <Pressable
          style={({ pressed }) => [styles.tile, pressed && { opacity: 0.9 }]}
          onPress={() => toggleSelect(item.messageId)}
        >
          {showMic ? (
            <View style={[styles.thumb, styles.voicePh, { backgroundColor: theme.segmentTrack, borderColor: theme.borderSubtle }]}>
              <Mic size={22} color={theme.textMuted} strokeWidth={2} />
            </View>
          ) : (
            <SentMediaThumb displayUri={displayUri} theme={theme} />
          )}
          <View
            style={[
              styles.chk,
              {
                borderColor: isOn ? theme.accent : theme.border,
                backgroundColor: isOn ? theme.accent : theme.elevated,
              },
            ]}
          >
            {isOn ? <Check size={12} color={theme.accentFg} strokeWidth={2.8} /> : null}
          </View>
        </Pressable>
      );
    },
    [selected, theme, toggleSelect]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.85 }]}
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]}>{t('storage.pageTitle')}</Text>
        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        style={[styles.scroll, styles.scrollUnderBar]}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 20 + insets.bottom + (nSelected ? 76 : 0) }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.hint, { color: theme.textMuted }]}>{t('storage.pageHint')}</Text>

        <View style={cardShell}>
          <Pressable
            style={({ pressed }) => [styles.cacheRow, { borderBottomColor: theme.borderSubtle }, pressed && { opacity: 0.92 }]}
            onPress={clearLocalCache}
            disabled={clearingCache}
          >
            <View style={[styles.squircle, { backgroundColor: theme.accent }]}>
              <HardDrive size={18} color={theme.accentFg} strokeWidth={2} />
            </View>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{t('profile.clearCache')}</Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                {clearingCache ? t('profile.clearing') : t('profile.clearCacheSub')}
              </Text>
            </View>
            {clearingCache ? <ActivityIndicator size="small" color={theme.accent} /> : null}
          </Pressable>

          <View style={[styles.segmentPad, { borderBottomColor: theme.borderSubtle }]}>
            <SegmentTabs<MediaKind>
              variant="default"
              compact
              value={mediaKind}
              onChange={setMediaKind}
              options={[
                { key: 'image', label: t('storage.tabImages') },
                { key: 'video', label: t('storage.tabVideos') },
                { key: 'voice', label: t('storage.tabAudio') },
              ]}
            />
          </View>

          <View style={styles.listHeader}>
            <Text style={[styles.listTitle, { color: theme.text }]}>{t('storage.categoryLabel')}</Text>
            <View style={styles.listHeaderBtns}>
              <Pressable
                style={({ pressed }) => [styles.textBtn, pressed && { opacity: 0.75 }]}
                onPress={selectAllToggle}
                disabled={!items.length}
              >
                <Text style={[styles.textBtnLabel, { color: items.length ? theme.accent : theme.textMuted }]}>
                  {allSelected ? t('storage.deselectAll') : t('storage.selectAll')}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.textBtn, pressed && { opacity: 0.75 }]}
                onPress={() => void loadList()}
                disabled={loading}
              >
                <Text style={[styles.textBtnLabel, { color: theme.accent }]}>{t('profile.refresh')}</Text>
              </Pressable>
            </View>
          </View>

          {loading ? (
            <View style={styles.centerPad}>
              <ActivityIndicator size="small" color={theme.accent} />
            </View>
          ) : error ? (
            <Text style={[styles.err, { color: theme.errorText }]}>{error}</Text>
          ) : items.length === 0 ? (
            <Text style={[styles.empty, { color: theme.textMuted }]}>{t('storage.empty')}</Text>
          ) : (
            <View style={styles.grid}>
              {chunkRows(items, 3).map((row) => (
                <View style={styles.colWrap} key={row.map((r) => r.messageId).join('|')}>
                  {row.map((item) => (
                    <View key={item.messageId} style={styles.gridCell}>
                      {renderTile({ item })}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {nSelected > 0 ? (
        <View
          style={[
            styles.bulkBar,
            {
              paddingBottom: Math.max(10, insets.bottom + 4),
              backgroundColor: theme.navBg,
              borderTopColor: theme.borderSubtle,
            },
          ]}
        >
          <View style={styles.bulkBarTop}>
            <Text style={[styles.bulkMeta, { color: theme.textSecondary }]}>
              {t('storage.selectedCount').replace(/\{n\}/g, String(nSelected))}
            </Text>
          </View>
          <View style={styles.bulkActions}>
            <Pressable
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  borderColor: theme.accent,
                  backgroundColor: theme.accentSoft,
                },
                pressed && { opacity: 0.9 },
              ]}
              onPress={onBulkSave}
              disabled={bulkBusy}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityRole="button"
            >
              {bulkBusy ? (
                <ActivityIndicator size="small" color={theme.accent} />
              ) : (
                <>
                  <Download size={16} color={theme.accent} strokeWidth={2} />
                  <Text style={[styles.bulkBtnText, { color: theme.accent }]}>{t('storage.bulkSave')}</Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  borderColor: theme.errorBorder,
                  backgroundColor: theme.errorBg,
                },
                pressed && { opacity: 0.9 },
              ]}
              onPress={onBulkDelete}
              disabled={bulkBusy}
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityRole="button"
            >
              {bulkBusy ? (
                <ActivityIndicator size="small" color={theme.errorText} />
              ) : (
                <>
                  <Trash2 size={16} color={theme.errorText} strokeWidth={2} />
                  <Text style={[styles.bulkBtnText, { color: theme.errorText }]}>{t('storage.bulkDelete')}</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const SQUIRCLE = 36;
const S_RADIUS = 7;
const GAP = 6;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8, borderRadius: 6 },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  topBarSpacer: { width: 40 },
  scroll: { flex: 1 },
  /** Keeps the fixed bulk bar above the scroll layer so taps reach Save / Delete on web. */
  scrollUnderBar: { zIndex: 0 },
  scrollContent: { paddingHorizontal: 16, paddingTop: 10 },
  hint: { fontSize: 12, lineHeight: 17, marginBottom: 10, paddingHorizontal: 0, fontWeight: '500' },
  cardShell: { borderRadius: 8, overflow: 'hidden', marginBottom: 6 },
  cacheRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
  rowSub: { fontSize: 12, marginTop: 3, lineHeight: 16, fontWeight: '500' },
  segmentPad: { paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
  },
  listTitle: { fontSize: 13, fontWeight: '700', letterSpacing: -0.1 },
  listHeaderBtns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  textBtn: { paddingVertical: 6, paddingHorizontal: 8 },
  textBtnLabel: { fontSize: 13, fontWeight: '600' },
  centerPad: { paddingVertical: 24, alignItems: 'center' },
  err: { paddingHorizontal: 12, paddingBottom: 14, fontSize: 13 },
  empty: { paddingHorizontal: 12, paddingBottom: 18, fontSize: 13, lineHeight: 18 },
  grid: { paddingBottom: 6 },
  colWrap: {
    flexDirection: 'row',
    gap: GAP,
    marginBottom: GAP,
    paddingHorizontal: 8,
  },
  gridCell: { flex: 1, minWidth: 0 },
  tile: { width: '100%', aspectRatio: 1 },
  thumb: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(15,23,42,0.04)',
  },
  voicePh: { alignItems: 'center', justifyContent: 'center', borderWidth: 0 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  chk: {
    position: 'absolute',
    top: 5,
    left: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: Platform.OS === 'web' ? 10000 : 100,
    elevation: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  bulkBarTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  bulkMeta: { fontSize: 11, fontWeight: '600', letterSpacing: 0.2 },
  bulkActions: { flexDirection: 'row', gap: 8 },
  bulkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bulkBtnText: { fontSize: 13, fontWeight: '600', letterSpacing: 0.1 },
});
