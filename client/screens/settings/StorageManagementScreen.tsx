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
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SegmentTabs } from '../../components/SegmentTabs';
import PremiumSurface from '../../components/premium/PremiumSurface';
import { profileRadius, profileSpace } from '../../lib/premium/profileTokens';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import { SETTINGS_SCREEN_SAFE_EDGES_BOTTOM } from '../../lib/shellLayout';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { ensureSession, setMemoryAccessToken } from '../../lib/circleSession';
import type { ShellTheme } from '../../lib/shellTheme';
import { saveRemoteMediaItemsToDevice, type SaveRemoteMediaKind } from '../../lib/saveRemoteMediaToDevice';
import {
  bulkPermanentlyDeleteSentMedia,
  clearAppCacheData,
  fetchSentMedia,
  type SentMediaItem,
} from '../../lib/storageManagerApi';

type MediaKind = 'image' | 'sticker' | 'video' | 'voice';

type DateRangeKey = 'all' | 'd7' | 'd30' | 'd90' | 'y1' | 'older1y';

function sentAtMs(it: SentMediaItem): number {
  const raw = Number(it.sentAt || 0);
  if (!raw) return 0;
  return raw < 1e12 ? raw * 1000 : raw;
}

function filterAndSortSentMedia(
  list: SentMediaItem[],
  range: DateRangeKey,
  sort: 'newest' | 'oldest'
): SentMediaItem[] {
  const now = Date.now();
  const day = 86400000;
  const cutoff = (days: number) => now - days * day;
  let out = [...list];
  switch (range) {
    case 'all':
      break;
    case 'd7':
      out = out.filter((i) => sentAtMs(i) >= cutoff(7));
      break;
    case 'd30':
      out = out.filter((i) => sentAtMs(i) >= cutoff(30));
      break;
    case 'd90':
      out = out.filter((i) => sentAtMs(i) >= cutoff(90));
      break;
    case 'y1':
      out = out.filter((i) => sentAtMs(i) >= cutoff(365));
      break;
    case 'older1y':
      out = out.filter((i) => {
        const t = sentAtMs(i);
        return t > 0 && t < cutoff(365);
      });
      break;
    default:
      break;
  }
  out.sort((a, b) => {
    const da = sentAtMs(a);
    const db = sentAtMs(b);
    return sort === 'newest' ? db - da : da - db;
  });
  return out;
}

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
    ? { boxShadow: '0 2px 8px rgba(15, 23, 42, 0.06), 0 8px 24px rgba(15, 23, 42, 0.04)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 3,
      };
}

export default function StorageManagementScreen({ userId, onBack, onRemoteMediaDeleted }: Props) {
  const { theme, mode } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();

  const [mediaKind, setMediaKind] = useState<MediaKind>('image');
  const [items, setItems] = useState<SentMediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, true>>({});
  const [clearingCache, setClearingCache] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [dateRange, setDateRange] = useState<DateRangeKey>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [categoryCounts, setCategoryCounts] = useState<Record<MediaKind, number>>({
    image: 0,
    sticker: 0,
    video: 0,
    voice: 0,
  });

  const totalCount = useMemo(
    () => categoryCounts.image + categoryCounts.sticker + categoryCounts.video + categoryCounts.voice,
    [categoryCounts]
  );

  const recentFiles = useMemo(
    () => [...items].sort((a, b) => sentAtMs(b) - sentAtMs(a)).slice(0, 6),
    [items]
  );

  const selectedIds = useMemo(() => Object.keys(selected), [selected]);
  const nSelected = selectedIds.length;

  const filteredItems = useMemo(
    () => filterAndSortSentMedia(items, dateRange, sortOrder),
    [items, dateRange, sortOrder]
  );

  useEffect(() => {
    setSelected({});
  }, [dateRange, sortOrder]);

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

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const kinds: MediaKind[] = ['image', 'sticker', 'video', 'voice'];
        const counts: Record<MediaKind, number> = { image: 0, sticker: 0, video: 0, voice: 0 };
        await Promise.all(
          kinds.map(async (kind) => {
            const list = await fetchSentMedia(userId, kind);
            counts[kind] = list.length;
          })
        );
        if (!cancelled) setCategoryCounts(counts);
      } catch {
        if (!cancelled) setCategoryCounts({ image: 0, sticker: 0, video: 0, voice: 0 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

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

  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((it) => selected[it.messageId]);

  const selectAllToggle = useCallback(() => {
    if (!filteredItems.length) return;
    if (allFilteredSelected) {
      setSelected({});
      return;
    }
    const next: Record<string, true> = {};
    for (const it of filteredItems) next[it.messageId] = true;
    setSelected(next);
  }, [allFilteredSelected, filteredItems]);

  const dateFilterOptions = useMemo(
    () =>
      [
        { key: 'all' as const, label: t('storage.dateAll') },
        { key: 'd7' as const, label: t('storage.date7d') },
        { key: 'd30' as const, label: t('storage.date30d') },
        { key: 'd90' as const, label: t('storage.date90d') },
        { key: 'y1' as const, label: t('storage.dateYear') },
        { key: 'older1y' as const, label: t('storage.dateOlderYear') },
      ] as const,
    [t]
  );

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
            .then(() => alertStorageOutcome(t('settings.cacheClearedTitle'), t('settings.cacheClearedBody')))
            .catch((e) => alertStorageOutcome(t('settings.storage'), e instanceof Error ? e.message : String(e)))
            .finally(() => setClearingCache(false));
        },
      },
    ]);
  }, [clearingCache, t]);

  const onBulkSave = useCallback(() => {
    if (!nSelected || bulkBusy) return;
    void (async () => {
      const chosen = filteredItems.filter((it) => selected[it.messageId]);
      const payload = chosen.map((it) => {
        const k: SaveRemoteMediaKind =
          it.kind === 'sticker' || it.kind === 'video' || it.kind === 'voice' ? it.kind : 'image';
        return { url: it.mediaUrl, messageId: it.messageId, kind: k };
      });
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
  }, [bulkBusy, filteredItems, nSelected, selected, t, userId]);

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

  const emptyMinH = Math.max(148, Math.round(windowHeight * 0.28));

  return (
    <SafeAreaView
      style={[
        styles.safe,
        { backgroundColor: settingsPageBackground(mode) },
        Platform.OS === 'web' ? { minHeight: windowHeight, width: '100%' } : null,
      ]}
      edges={SETTINGS_SCREEN_SAFE_EDGES_BOTTOM}
    >
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <View
        style={[
          styles.topBar,
          {
            backgroundColor: mode === 'light' ? theme.surface2 : settingsPageBackground(mode),
            borderBottomColor: theme.borderSubtle,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('auth.back')}
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.85 }]}
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2.2} />
        </Pressable>

        <View style={styles.topBarCenter}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allFilteredSelected, disabled: !filteredItems.length }}
            accessibilityLabel={allFilteredSelected ? t('storage.deselectAll') : t('storage.selectAll')}
            style={({ pressed }) => [
              styles.topBarSelectAll,
              pressed && filteredItems.length > 0 && { opacity: 0.88 },
            ]}
            onPress={selectAllToggle}
            disabled={!filteredItems.length}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          >
            <View
              style={[
                styles.selectAllDot,
                {
                  borderColor: allFilteredSelected ? theme.accent : theme.border,
                  backgroundColor: allFilteredSelected ? theme.accent : theme.elevated,
                },
              ]}
            >
              {allFilteredSelected ? <Check size={12} color={theme.accentFg} strokeWidth={2.8} /> : null}
            </View>
            <Text
              style={[
                styles.topBarSelectAllLabel,
                { color: filteredItems.length ? theme.textSecondary : theme.textMuted },
              ]}
              numberOfLines={1}
            >
              {allFilteredSelected ? t('storage.deselectAll') : t('storage.selectAll')}
            </Text>
          </Pressable>

          <View style={styles.titleBrandRow}>
            <View style={[styles.squircle, { backgroundColor: theme.accent }]} accessibilityElementsHidden>
              <HardDrive size={18} color={theme.accentFg} strokeWidth={2} />
            </View>
            <Text
              style={[styles.topTitle, { color: theme.profileTitle }]}
              accessibilityRole="header"
              accessibilityHint={t('storage.pageHint')}
            >
              {t('storage.pageTitle')}
            </Text>
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.clearCache')}
          accessibilityHint={t('profile.clearCacheSub')}
          onPress={clearLocalCache}
          disabled={clearingCache}
          style={({ pressed }) => [styles.topBarRightBtn, pressed && !clearingCache && { opacity: 0.85 }]}
        >
          {clearingCache ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <HardDrive size={20} color={theme.accent} strokeWidth={2} />
          )}
        </Pressable>
      </View>

      <View
        style={[
          styles.stickyTabsStrip,
          {
            backgroundColor: mode === 'light' ? theme.surface2 : settingsPageBackground(mode),
            borderBottomColor: theme.borderSubtle,
          },
        ]}
      >
        <View style={styles.stickyTabsInner}>
          <SegmentTabs<MediaKind>
            variant="default"
            compact
            value={mediaKind}
            onChange={setMediaKind}
            options={[
              { key: 'image', label: t('storage.tabImages') },
              { key: 'sticker', label: t('storage.tabStickers') },
              { key: 'video', label: t('storage.tabVideos') },
              { key: 'voice', label: t('storage.tabAudio') },
            ]}
          />
        </View>
      </View>

      <View style={styles.bodyFill}>
        <ScrollView
          style={[styles.scroll, styles.scrollUnderBar]}
          contentContainerStyle={[
            styles.scrollContent,
            {
              flexGrow: 1,
              paddingTop: 12,
              paddingBottom: 20 + insets.bottom + (nSelected ? 76 : 0),
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <PremiumSurface style={styles.usageHeader} glow padded>
            <Text style={[styles.usageTitle, { color: theme.text }]}>Storage usage</Text>
            <Text style={[styles.usageSub, { color: theme.textMuted }]}>
              {totalCount > 0
                ? `${totalCount} files across images, stickers, videos, and voice`
                : 'Counts reflect uploaded chat media'}
            </Text>
            <View style={[styles.usageTrack, { backgroundColor: theme.segmentTrack }]}>
              {(['image', 'video', 'sticker', 'voice'] as const).map((kind) => {
                const count = categoryCounts[kind];
                const pct = totalCount > 0 ? (count / totalCount) * 100 : 0;
                if (pct <= 0) return null;
                const colors: Record<MediaKind, string> = {
                  image: '#38bdf8',
                  video: '#a78bfa',
                  sticker: '#fbbf24',
                  voice: '#34d399',
                };
                return (
                  <View
                    key={kind}
                    style={[styles.usageSegment, { width: `${Math.max(pct, 4)}%`, backgroundColor: colors[kind] }]}
                  />
                );
              })}
            </View>
          </PremiumSurface>

          <View style={styles.categoryGrid}>
            {(
              [
                { kind: 'image' as const, label: t('storage.tabImages'), color: '#38bdf8' },
                { kind: 'video' as const, label: t('storage.tabVideos'), color: '#a78bfa' },
                { kind: 'sticker' as const, label: t('storage.tabStickers'), color: '#fbbf24' },
                { kind: 'voice' as const, label: t('storage.tabAudio'), color: '#34d399' },
              ] as const
            ).map((cat) => {
              const active = mediaKind === cat.kind;
              return (
                <Pressable
                  key={cat.kind}
                  onPress={() => setMediaKind(cat.kind)}
                  style={({ pressed }) => [
                    styles.categoryCard,
                    {
                      backgroundColor: active ? theme.accentSoft : theme.surface,
                      borderColor: active ? theme.accent : theme.borderSubtle,
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <Text style={[styles.categoryCount, { color: theme.text }]}>{categoryCounts[cat.kind]}</Text>
                  <Text style={[styles.categoryLabel, { color: active ? theme.accent : theme.textMuted }]}>
                    {cat.label}
                  </Text>
                  <View style={[styles.categoryDot, { backgroundColor: cat.color }]} />
                </Pressable>
              );
            })}
          </View>

          {recentFiles.length > 0 ? (
            <View style={styles.recentBlock}>
              <Text style={[styles.recentTitle, { color: theme.accent }]}>Recent files</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentRow}>
                {recentFiles.map((item) => {
                  const displayUri =
                    resolveAbsoluteCircleMediaUrl(item.thumbnailUrl || item.mediaUrl) ??
                    String(item.thumbnailUrl || item.mediaUrl || '').trim();
                  return (
                    <Pressable
                      key={item.messageId}
                      onPress={() => {
                        setMediaKind(item.kind === 'sticker' || item.kind === 'video' || item.kind === 'voice' ? item.kind : 'image');
                        toggleSelect(item.messageId);
                      }}
                      style={({ pressed }) => [styles.recentTile, pressed && { opacity: 0.88 }]}
                    >
                      <SentMediaThumb displayUri={displayUri} theme={theme} />
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <View style={[cardShell, styles.cardFlex]}>
            <View style={styles.listHeader}>
              <Text style={[styles.listTitle, { color: theme.profileTitle }]}>{t('storage.categoryLabel')}</Text>
              <Pressable
                style={({ pressed }) => [styles.textBtn, pressed && { opacity: 0.75 }]}
                onPress={() => void loadList()}
                disabled={loading}
              >
                <Text style={[styles.textBtnLabel, { color: theme.accent }]}>{t('profile.refresh')}</Text>
              </Pressable>
            </View>

            <View style={[styles.filterRow, { borderBottomColor: theme.borderSubtle }]}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsInner}>
                {dateFilterOptions.map(({ key, label }) => {
                  const on = dateRange === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => setDateRange(key)}
                      style={({ pressed }) => [
                        styles.filterChip,
                        {
                          backgroundColor: on ? theme.accentSoft : theme.surface2,
                          borderColor: on ? theme.accent : theme.borderSubtle,
                        },
                        pressed && { opacity: 0.88 },
                      ]}
                    >
                      <Text
                        style={[styles.filterChipLabel, { color: on ? theme.accent : theme.textSecondary }]}
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
                <Pressable
                  onPress={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
                  style={({ pressed }) => [
                    styles.filterChip,
                    styles.filterChipSort,
                    { backgroundColor: theme.segmentTrack, borderColor: theme.borderSubtle },
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  <Text style={[styles.filterChipLabel, { color: theme.text, fontWeight: '700' }]}>
                    {sortOrder === 'newest' ? t('storage.sortNewest') : t('storage.sortOldest')}
                  </Text>
                </Pressable>
              </ScrollView>
            </View>

            {loading ? (
              <View style={styles.centerPad}>
                <ActivityIndicator size="small" color={theme.accent} />
              </View>
            ) : error ? (
              <Text style={[styles.err, { color: theme.errorText }]}>{error}</Text>
            ) : items.length === 0 ? (
              <View style={[styles.emptyBlock, { minHeight: emptyMinH }]}>
                <Text style={[styles.empty, { color: theme.textMuted }]}>{t('storage.empty')}</Text>
              </View>
            ) : filteredItems.length === 0 ? (
              <View style={[styles.emptyBlock, { minHeight: emptyMinH }]}>
                <Text style={[styles.empty, { color: theme.textMuted }]}>{t('storage.emptyFiltered')}</Text>
              </View>
            ) : (
              <View style={styles.grid}>
                {chunkRows(filteredItems, 3).map((row) => (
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
      </View>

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
const S_RADIUS = 10;
const GAP = 6;

const styles = StyleSheet.create({
  safe: { flex: 1, width: '100%' },
  bodyFill: { flex: 1, minHeight: 0, width: '100%', alignSelf: 'stretch' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: { padding: 8, borderRadius: 6 },
  topBarCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
    gap: 8,
    paddingHorizontal: 2,
  },
  topBarSelectAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '34%',
    flexShrink: 1,
  },
  topBarSelectAllLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.02, flexShrink: 1 },
  titleBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
    minWidth: 0,
  },
  topTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, flexShrink: 1, minWidth: 0 },
  topBarRightBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  scroll: { flex: 1 },
  /** Keeps the fixed bulk bar above the scroll layer so taps reach Save / Delete on web. */
  scrollUnderBar: { zIndex: 0 },
  scrollContent: { paddingHorizontal: 16 },
  stickyTabsStrip: {
    width: '100%',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  stickyTabsInner: { alignSelf: 'stretch', width: '100%' },
  cardShell: { borderRadius: 14, overflow: 'hidden', marginBottom: 6 },
  cardFlex: { flexGrow: 1 },
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 2,
  },
  listTitle: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  selectAllDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filterChipsInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingRight: 16,
  },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipSort: { marginLeft: 4 },
  filterChipLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.1 },
  textBtn: { paddingVertical: 6, paddingHorizontal: 8 },
  textBtnLabel: { fontSize: 13, fontWeight: '600' },
  centerPad: { paddingVertical: 24, alignItems: 'center' },
  err: { paddingHorizontal: 12, paddingBottom: 14, fontSize: 13 },
  emptyBlock: {
    minHeight: 148,
    paddingHorizontal: 12,
    paddingBottom: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  empty: { fontSize: 14, lineHeight: 20, textAlign: 'center', fontWeight: '500' },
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
  usageHeader: { marginBottom: profileSpace.md },
  usageTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.3 },
  usageSub: { fontSize: 13, fontWeight: '500', marginTop: 4, marginBottom: profileSpace.md },
  usageTrack: {
    height: 10,
    borderRadius: profileRadius.pill,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  usageSegment: { height: '100%' },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: profileSpace.sm,
    marginBottom: profileSpace.lg,
  },
  categoryCard: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '46%',
    borderRadius: profileRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    padding: profileSpace.md,
    minHeight: 88,
    gap: 4,
  },
  categoryCount: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  categoryLabel: { fontSize: 12, fontWeight: '700' },
  categoryDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
  recentBlock: { marginBottom: profileSpace.lg, gap: profileSpace.sm },
  recentTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  recentRow: { flexDirection: 'row', gap: profileSpace.sm },
  recentTile: { width: 72, height: 72, borderRadius: profileRadius.sm, overflow: 'hidden' },
});
