import * as Haptics from 'expo-haptics';
import { ArrowLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import MartProductTile from '../components/circleMart/MartProductTile';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { CircleLiveProvider, useCircleLiveSyncDiscoverIds } from '../contexts/CircleLiveContext';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { FEATURED_COMMUNITY_CIRCLES } from '../lib/featuredCommunityCircles';
import {
  fetchCircleContext,
  joinCircleApi,
  type CircleContext,
  type DiscoverCircle,
} from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';

type Props = {
  onBack: () => void;
  onOpenCircle: (circleIdOrSlug: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
};

function contextToDiscover(ctx: CircleContext, tagline: string): DiscoverCircle {
  const mergedRules = ctx.rulesText?.trim() ? ctx.rulesText.trim() : tagline;
  return {
    circleId: ctx.circleId,
    slug: ctx.slug,
    title: ctx.title,
    chatId: ctx.chatId,
    memberCount: ctx.memberCount,
    lastActivityAt: 0,
    isMember: ctx.isMember,
    iconUrl: ctx.iconUrl,
    bannerUrl: ctx.bannerUrl,
    rulesText: mergedRules,
  };
}

function OurCirclesExploreScreenInner({ onBack, onOpenCircle, onOpenCircleInfo }: Props) {
  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const insets = useSafeAreaInsets();

  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoverCircle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const discoverCircleIds = useMemo(() => items.map((c) => c.circleId), [items]);
  useCircleLiveSyncDiscoverIds(discoverCircleIds);

  const load = useCallback(async () => {
    const s = await ensureSession();
    setUserId(s.userId);
    setError(null);
    const loaded: DiscoverCircle[] = [];
    for (const ref of FEATURED_COMMUNITY_CIRCLES) {
      try {
        const ctx = await fetchCircleContext(s.userId, ref.slug);
        loaded.push(contextToDiscover(ctx, isZh ? ref.taglineZh : ref.taglineEn));
      } catch {
        /* skip unknown / private slugs */
      }
    }
    setItems(loaded);
    return s.userId;
  }, [isZh]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void (async () => {
      try {
        await load();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (alive) setLoading(false);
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

  const title = isZh ? '精选圈子' : 'Our circles';
  const subtitle = isZh ? '加入这些官方与社区空间。' : 'Join featured community spaces like ACO, Dancing, and Hatchcore.';
  const emptyHint = isZh ? '暂时没有可用的圈子。请稍后再试或联系管理员添加 slug。' : 'No featured circles loaded. Check slug config or try again later.';

  const listHeader = useMemo(
    () => (
      <View style={styles.hero}>
        <Text style={[styles.heroTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.heroSub, { color: theme.textMuted }]}>{subtitle}</Text>
      </View>
    ),
    [subtitle, theme.text, theme.textMuted, title]
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <View style={[styles.toolbar, { borderBottomColor: theme.border }]}>
        <Pressable
          onPress={onBack}
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.75 }]}
          accessibilityRole="button"
          accessibilityLabel={isZh ? '返回' : 'Go back'}
        >
          <ArrowLeft size={22} color={theme.text} strokeWidth={2.4} />
        </Pressable>
        <Text style={[styles.toolbarTitle, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.toolbarSpacer} />
      </View>

      {error ? (
        <View style={[styles.errBox, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
          <Text style={[styles.errText, { color: theme.errorText }]} numberOfLines={3}>
            {error}
          </Text>
          <Pressable onPress={() => void onRefresh()} accessibilityRole="button">
            <Text style={[styles.retry, { color: theme.accent }]}>{isZh ? '重试' : 'Retry'}</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(c) => c.circleId}
          extraData={[joiningId]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          ListHeaderComponent={listHeader}
          contentContainerStyle={[
            styles.listPad,
            { paddingBottom: 24 + Math.max(insets.bottom, 8) },
          ]}
          renderItem={({ item: c }) => {
            const cta = c.isMember
              ? t('mart.space.open')
              : joiningId === c.circleId
                ? t('mart.space.joining')
                : t('mart.space.join');
            return (
              <MartProductTile
                variant="circle"
                item={c}
                joining={joiningId === c.circleId}
                badgeLabel={t('mart.space.badge')}
                primaryLabel={cta}
                onPrimary={() => void handleJoinOrOpen(c)}
                onInfo={onOpenCircleInfo ? () => onOpenCircleInfo(c.slug || c.circleId) : undefined}
              />
            );
          }}
          ListEmptyComponent={
            !error ? (
              <View style={styles.emptyWrap}>
                <AppListStateBlock kind="paragraph" layout="centered" text={emptyHint} />
              </View>
            ) : null
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  toolbarSpacer: { width: 44 },
  hero: {
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 14,
    gap: 6,
  },
  heroTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  heroSub: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  listPad: { paddingHorizontal: 16, flexGrow: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  errBox: {
    marginHorizontal: 14,
    marginTop: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  errText: { fontWeight: '700' },
  retry: { fontWeight: '800' },
  emptyWrap: { paddingTop: 24 },
});

export default function OurCirclesExploreScreen(props: Props) {
  return (
    <CircleLiveProvider>
      <OurCirclesExploreScreenInner {...props} />
    </CircleLiveProvider>
  );
}
