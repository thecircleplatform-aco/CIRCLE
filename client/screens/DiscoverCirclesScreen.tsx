import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CircleCard from '../components/CircleCard';
import { SearchHeader } from '../components/SearchHeader';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { CircleLiveProvider, useCircleLiveSyncDiscoverIds } from '../contexts/CircleLiveContext';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { discoverCirclesApi, joinCircleApi, type DiscoverCircle } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';

type Props = {
  darkMode?: boolean;
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
};

const FETCH_LIMIT = 50;
const DEBOUNCE_MS = 360;

function DiscoverSkeletonCard({ darkMode }: { darkMode: boolean }) {
  return (
    <View style={[styles.skeletonCard, darkMode && styles.skeletonCardDark]}>
      <View style={[styles.skeletonCover, darkMode && styles.skeletonCoverDark]} />
      <View style={styles.skeletonContent}>
        <View>
          <View style={[styles.skeletonTitle, darkMode && styles.skeletonLineDark]} />
          <View style={[styles.skeletonSub, darkMode && styles.skeletonLineMuted]} />
        </View>
        <View style={styles.skeletonBottom}>
          <View style={[styles.skeletonMeta, darkMode && styles.skeletonLineMuted]} />
          <View style={[styles.skeletonBtn, darkMode && styles.skeletonBtnDark]} />
        </View>
      </View>
    </View>
  );
}

function DiscoverCirclesScreenInner({
  darkMode = false,
  onOpenCircle,
  onOpenCircleInfo,
}: Props) {
  const { t } = useAppUiLocale();
  const { width } = useWindowDimensions();
  /** Mobile: one card per row; wider viewports step up to 2 then 3 columns. */
  const numColumns = useMemo(() => {
    if (width < 520) return 1;
    if (width < 900) return 2;
    return 3;
  }, [width]);
  const listMaxWidth = Math.min(numColumns >= 3 ? 1100 : 960, width);

  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoverCircle[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [bootLoading, setBootLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const discoverCircleIds = useMemo(() => items.map((c) => c.circleId), [items]);
  useCircleLiveSyncDiscoverIds(discoverCircleIds);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]);

  const load = useCallback(async () => {
    const s = await ensureSession();
    setUserId(s.userId);
    const rows = await discoverCirclesApi(s.userId, {
      limit: FETCH_LIMIT,
      search: debouncedSearch || undefined,
    });
    setItems(rows);
    return s.userId;
  }, [debouncedSearch]);

  useEffect(() => {
    let alive = true;
    setError(null);
    setBootLoading(true);
    void (async () => {
      try {
        await load();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setBootLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const handleJoinOrOpen = useCallback(
    async (c: DiscoverCircle) => {
      if (!userId) return;
      if (!c.isMember) {
        try {
          setJoiningId(c.circleId);
          await joinCircleApi(userId, c.circleId);
          setItems((prev) =>
            prev.map((p) => (p.circleId === c.circleId ? { ...p, isMember: true } : p))
          );
          if (Platform.OS !== 'web') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
          return;
        } finally {
          setJoiningId(null);
        }
      }
      onOpenCircle(c.slug || c.circleId);
    },
    [onOpenCircle, userId]
  );

  const listPadding = useMemo(
    () => ({
      paddingHorizontal: 16,
      /** Extra space so the last card’s CTA clears the bottom tab bar on phones / PWA. */
      paddingBottom: 168,
      maxWidth: listMaxWidth,
      alignSelf: 'center' as const,
      width: '100%' as const,
    }),
    [listMaxWidth]
  );

  const renderItem = useCallback(
    ({ item }: { item: DiscoverCircle }) => (
      <View style={numColumns === 1 ? styles.cellFull : styles.cellGridItem}>
        <CircleCard
          item={item}
          joining={joiningId === item.circleId}
          onOpen={() => void handleJoinOrOpen(item)}
          showLiveDiscoverStats
          onInfoPress={
            onOpenCircleInfo ? () => onOpenCircleInfo(item.slug || item.circleId) : undefined
          }
        />
      </View>
    ),
    [handleJoinOrOpen, joiningId, numColumns, onOpenCircleInfo]
  );

  return (
    <SafeAreaView style={[styles.safe, darkMode && styles.safeDark]} edges={['top', 'left', 'right']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={[styles.headerAnchor, darkMode && styles.headerAnchorDark]}>
        <SearchHeader
          title="Discover"
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Search circles (music, gaming, AI…)"
        />
        {error ? (
          <View style={[styles.errInline, darkMode && styles.errInlineDark]}>
            <Text style={[styles.errInlineText, darkMode && styles.errInlineTextDark]} numberOfLines={2}>
              {error}
            </Text>
            <Pressable
              style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
              onPress={() => void onRefresh()}
              accessibilityRole="button"
              accessibilityLabel="Retry loading circles"
            >
              <Text style={styles.retryBtnText}>Retry</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {bootLoading ? (
        <View style={[styles.skeletonList, { maxWidth: listMaxWidth, alignSelf: 'center', width: '100%' }]}>
          {[0, 1, 2].map((k) => (
            <DiscoverSkeletonCard key={k} darkMode={darkMode} />
          ))}
          <ActivityIndicator style={{ marginTop: 12 }} color={darkMode ? '#94a3b8' : '#64748b'} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.circleId}
          numColumns={numColumns}
          key={`discover-cols-${numColumns}`}
          extraData={joiningId}
          columnWrapperStyle={numColumns > 1 ? styles.columnWrap : undefined}
          renderItem={renderItem}
          contentContainerStyle={listPadding}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <AppListStateBlock
                kind="paragraph"
                layout="centered"
                text={debouncedSearch ? t('discover.circles.empty.search') : t('discover.circles.empty.default')}
              />
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

export default function DiscoverCirclesScreen(props: Props) {
  return (
    <CircleLiveProvider>
      <DiscoverCirclesScreenInner {...props} />
    </CircleLiveProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#ffffff' },
  safeDark: { backgroundColor: '#000000' },
  headerAnchor: {
    borderBottomWidth: 0,
    borderBottomColor: 'transparent',
  },
  headerAnchorDark: {
    borderBottomColor: 'transparent',
  },
  errInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  errInlineDark: {
    backgroundColor: 'rgba(127, 29, 29, 0.35)',
    borderColor: 'rgba(252, 165, 165, 0.35)',
  },
  errInlineText: { flex: 1, color: '#991b1b', fontWeight: '600', fontSize: 13 },
  errInlineTextDark: { color: '#fecaca' },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 7,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  retryBtnText: { color: '#991b1b', fontWeight: '800', fontSize: 13 },
  skeletonList: { paddingHorizontal: 16, paddingTop: 8 },
  skeletonCard: {
    position: 'relative',
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: '#e2e8f0',
    marginBottom: 12,
  },
  skeletonCardDark: {
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0f172a',
  },
  skeletonCover: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#cbd5e1',
    zIndex: 0,
  },
  skeletonCoverDark: { backgroundColor: '#1e293b' },
  skeletonContent: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 14,
    zIndex: 1,
  },
  skeletonTitle: { width: '58%', height: 20, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.55)' },
  skeletonSub: { marginTop: 8, width: '72%', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.4)' },
  skeletonBottom: { marginTop: 12, gap: 10 },
  skeletonMeta: { width: '48%', height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.35)' },
  skeletonBtn: { width: 128, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.5)' },
  skeletonBtnDark: { backgroundColor: 'rgba(255,255,255,0.12)' },
  skeletonLineDark: { backgroundColor: 'rgba(255,255,255,0.14)' },
  skeletonLineMuted: { backgroundColor: 'rgba(255,255,255,0.1)' },
  columnWrap: {
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 0,
  },
  cellGridItem: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
  },
  cellFull: {
    width: '100%',
    paddingHorizontal: 0,
  },
  centerBox: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 },
});
