/** Legacy prototype; Explore uses DiscoverCirclesScreen for browse + search. */
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CircleCard from '../components/CircleCard';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { joinCircleApi, type DiscoverCircle } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import { fetchHomeApi } from '../lib/homeApi';

type Props = {
  darkMode?: boolean;
  onOpenCircle: (circleId: string) => void;
};

function formatCount(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  return String(Math.round(n));
}

export default function HomeScreen({ darkMode = false, onOpenCircle }: Props) {
  const { t } = useAppUiLocale();
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoverCircle[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [bootLoading, setBootLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const load = useCallback(
    async () => {
      const s = await ensureSession();
      setUserId(s.userId);
      const home = await fetchHomeApi(s.userId, 'for_you');
      const filtered =
        search.trim().length > 0
          ? home.recommendedCircles.filter(
              (c) =>
                c.title.toLowerCase().includes(search.trim().toLowerCase()) ||
                c.slug.toLowerCase().includes(search.trim().toLowerCase())
            )
          : home.recommendedCircles;
      setItems(filtered);
      return s.userId;
    },
    [search]
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      setError(null);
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

  const list = useMemo(() => items.slice(0, 10), [items]);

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

  return (
    <SafeAreaView style={[styles.safe, darkMode && styles.safeDark]} edges={['top', 'left', 'right']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={[styles.title, darkMode && styles.titleDark]}>{t('home.title')}</Text>
        <Text style={[styles.sub, darkMode && styles.subDark]}>
          {t('home.sub')}
        </Text>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={t('home.searchPlaceholder')}
          placeholderTextColor="#94a3b8"
          style={[styles.search, darkMode && styles.searchDark]}
          onSubmitEditing={() => void onRefresh()}
          returnKeyType="search"
        />

        {error ? (
          <View style={styles.errBox}>
            <Text style={styles.errText}>{error}</Text>
          </View>
        ) : null}

        {bootLoading ? (
          <View style={styles.circleGrid}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <View key={`sk-${idx}`} style={styles.skeletonCard}>
                <View style={styles.skeletonTitle} />
                <View style={styles.skeletonSub} />
                <View style={styles.skeletonBtn} />
              </View>
            ))}
          </View>
        ) : null}

        {list.length === 0 ? (
          <View style={styles.centerBox}>
            <Text style={[styles.empty, darkMode && styles.emptyDark]}>{t('home.empty')}</Text>
          </View>
        ) : null}

        <View style={styles.circleGrid}>
          {list.map((c) => (
            <View key={c.circleId} style={styles.circleCell}>
              <CircleCard
                item={c}
                joining={joiningId === c.circleId}
                onOpen={() => void handleJoinOrOpen(c)}
              />
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  safeDark: { backgroundColor: '#000000' },
  scroll: { padding: 18, paddingBottom: 42 },
  title: { fontSize: 30, fontWeight: '900', color: '#0f172a', letterSpacing: -0.6 },
  titleDark: { color: '#e2e8f0' },
  sub: { marginTop: 6, marginBottom: 16, color: '#64748b', fontSize: 14, fontWeight: '500' },
  subDark: { color: '#94a3b8' },
  search: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#0f172a',
    fontWeight: '500',
    marginBottom: 14,
  },
  searchDark: {
    backgroundColor: '#000000',
    borderColor: 'rgba(255,255,255,0.14)',
    color: '#e2e8f0',
  },
  centerBox: { alignItems: 'center', paddingVertical: 28, gap: 10 },
  empty: { color: '#64748b', fontWeight: '600' },
  emptyDark: { color: '#94a3b8' },
  errBox: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errText: { color: '#991b1b', fontWeight: '600' },
  circleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  circleCell: {
    width: '48%',
    minWidth: 0,
  },
  skeletonCard: {
    width: '48%',
    aspectRatio: 4 / 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0f172a',
    marginBottom: 12,
    padding: 14,
    justifyContent: 'space-between',
  },
  skeletonTitle: { width: '55%', height: 22, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.14)' },
  skeletonSub: { width: '72%', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.1)' },
  skeletonBtn: { width: 120, height: 38, borderRadius: 11, backgroundColor: 'rgba(99,102,241,0.45)' },
});
