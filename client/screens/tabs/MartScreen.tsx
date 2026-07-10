import { Image } from 'expo-image';

import { Search, Star, TrendingUp } from 'lucide-react-native';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {

  ActivityIndicator,

  Alert,

  Platform,

  Pressable,

  ScrollView,

  StyleSheet,

  Text,

  useWindowDimensions,

  View,

} from 'react-native';



import { AppScreenHeader } from '../../components/AppScreenHeader';
import { BrandedHeaderMark } from '../../components/shell';

import MartInstallConfigSheet from '../../components/mart/MartInstallConfigSheet';
import { MiniCircleRowAvatar } from '../../components/mart/MiniCircleRowAvatar';
import { ChannelVerifiedBadge } from '../../components/circle/ChannelVerifiedBadge';
import { WebConsoleBenefitsSheet } from '../../components/mart/WebConsoleBenefitsSheet';
import MartMiniCircleProductScreen from '../../screens/mart/MartMiniCircleProductScreen';
import MartSearchScreen from '../../screens/mart/MartSearchScreen';
import MiniCircleRouterScreen from '../../screens/mart/MiniCircleRouterScreen';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';

import { useShellTheme } from '../../contexts/ShellThemeContext';

import {

  fetchCircleCatalogApi,

  fetchMyCircleInstallsApi,

  installCircleCatalogApi,

  resolveCatalogItemId,

  V1_MINI_CIRCLE_KIND,

  type CircleCatalogItem,

  type CircleCatalogKind,

  type CircleInstall,

} from '../../lib/circleCatalogApi';

import { MART_ENABLED } from '../../lib/martFeature';

import {
  FALLBACK_MART_MINI_CIRCLES,
  FALLBACK_SAVE_MESSAGES_CATALOG,
  miniCircleCoverImageSource,
} from '../../lib/martMiniCircleAssets';
import {
  isMartMiniCircleKind,
  isOpenableMiniCircle,
  mergeMartCatalogItems,
  MINI_CIRCLE_KINDS_NEEDING_NAME,
} from '../../lib/martMiniCircleCatalog';
import { aiAssistantTargetFromMiniKind, isMartRivennCanvasKind } from '../../lib/miniCircleRoutes';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';

import { ensureSession, prepareChatApiSession, withChatApiAuthRetry } from '../../lib/circleSession';

import { shellScrollPaddingBottom } from '../../lib/shellLayout';



type MiniCircleView = CircleCatalogKind | null;

type MartCategory = 'all' | 'mini_circles';

function sortMiniCircles(rows: CircleCatalogItem[]): CircleCatalogItem[] {
  return [...rows]
    .filter((item) => isMartMiniCircleKind(item.kind))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
}

function installCountForItem(item: CircleCatalogItem): number {
  return Math.max(0, Number(item.installCount ?? 0));
}

function formatUsesCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return `${count}`;
}

function publisherName(item: CircleCatalogItem): string {
  return item.publisherDisplayName?.trim() || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName;
}



type Props = {

  isTabActive?: boolean;

  onOpenChatAtMessage?: (payload: import('../../screens/mart/SaveMessageCircleScreen').OpenChatAtMessagePayload) => void;

  onOpenPrivateCircle?: (privateCircleId: string) => void;

  onOpenAiSupport?: () => void;

  onOpenAiAssistantChat?: (targetId: string) => void;

  onOpenMiniCircle?: (kind: CircleCatalogKind) => void;

  onOpenExploreCircle?: (slug: string) => void;

  onOpenChat?: (slugOrId: string) => void;

  onOpenUserProfile?: (userId: string) => void;

};



export default function MartScreen({
  isTabActive = true,
  onOpenChatAtMessage,
  onOpenPrivateCircle,
  onOpenAiSupport,
  onOpenAiAssistantChat,
  onOpenMiniCircle,
  onOpenExploreCircle,
  onOpenChat,
  onOpenUserProfile,
}: Props) {

  const { theme } = useShellTheme();

  const { t } = useAppUiLocale();

  const { width } = useWindowDimensions();

  const [searchOpen, setSearchOpen] = useState(false);

  const [category, setCategory] = useState<MartCategory>('all');

  const [catalogItems, setCatalogItems] = useState<CircleCatalogItem[]>(() =>
    mergeMartCatalogItems([])
  );

  const [installs, setInstalls] = useState<CircleInstall[]>([]);

  const [installBusyKind, setInstallBusyKind] = useState<CircleCatalogKind | null>(null);
  const [productDetailItem, setProductDetailItem] = useState<CircleCatalogItem | null>(null);
  const [activeTopTab, setActiveTopTab] = useState<'for_you' | 'top_charts' | 'kids' | 'categories'>('for_you');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const featuredScrollRef = useRef<ScrollView | null>(null);

  const [miniCircleView, setMiniCircleView] = useState<MiniCircleView>(null);
  const [configSheetItem, setConfigSheetItem] = useState<CircleCatalogItem | null>(null);
  const [webConsoleBenefitsOpen, setWebConsoleBenefitsOpen] = useState(false);

  const loadCatalog = useCallback(async () => {
    try {
      const s = await ensureSession();
      const [items, mine] = await Promise.all([
        fetchCircleCatalogApi(s.userId),
        fetchMyCircleInstallsApi(s.userId),
      ]);
      const published = mergeMartCatalogItems(items);
      setCatalogItems(published);
      setInstalls(mine);
    } catch {
      setCatalogItems(mergeMartCatalogItems([]));
      setInstalls([]);
    }
  }, []);



  useEffect(() => {

    if (isTabActive && MART_ENABLED) void loadCatalog();

  }, [isTabActive, loadCatalog]);



  const installedKinds = useMemo(() => new Set(installs.map((i) => i.kind)), [installs]);



  const filteredItems = useMemo(() => {
    return catalogItems.filter((item) => {
      if (!isMartMiniCircleKind(item.kind)) return false;
      if (category === 'mini_circles' && !isMartMiniCircleKind(item.kind)) return false;
      return true;
    });
  }, [catalogItems, category]);



  const heroItem =
    catalogItems.find((i) => i.kind === V1_MINI_CIRCLE_KIND) ??
    catalogItems[0] ??
    FALLBACK_SAVE_MESSAGES_CATALOG;

  const bestCirclesByTrend = useMemo(
    () =>
      [...filteredItems]
        .sort(
          (a, b) =>
            installCountForItem(b) - installCountForItem(a) ||
            Number(b.avgRating ?? 0) - Number(a.avgRating ?? 0) ||
            a.title.localeCompare(b.title)
        )
        .slice(0, 6),
    [filteredItems]
  );
  const featuredItems = useMemo(() => bestCirclesByTrend.slice(0, 4), [bestCirclesByTrend]);
  const suggestedItems = useMemo(() => filteredItems.slice(0, 10), [filteredItems]);

  const recentInstalledAtByKind = useMemo(() => {
    const map = new Map<CircleCatalogKind, number>();
    for (const install of installs) {
      const at = Number(install.installedAt ?? 0);
      const prev = map.get(install.kind) ?? 0;
      if (at >= prev) map.set(install.kind, at);
    }
    return map;
  }, [installs]);

  const recentItems = useMemo(() => {
    const installed = filteredItems
      .filter((item) => recentInstalledAtByKind.has(item.kind))
      .sort(
        (a, b) =>
          (recentInstalledAtByKind.get(b.kind) ?? 0) - (recentInstalledAtByKind.get(a.kind) ?? 0)
      );
    const base = installed.length ? installed : featuredItems;
    return base.slice(0, 6);
  }, [filteredItems, recentInstalledAtByKind, featuredItems]);

  const carouselItems = useMemo(
    () => (recentItems.length ? recentItems : [heroItem]),
    [recentItems, heroItem]
  );

  useEffect(() => {
    if (carouselItems.length < 2) return undefined;
    const id = setInterval(() => {
      setCarouselIndex((prev) => {
        const next = (prev + 1) % carouselItems.length;
        featuredScrollRef.current?.scrollTo({ x: next * (width - 32), animated: true });
        return next;
      });
    }, 3200);
    return () => clearInterval(id);
  }, [carouselItems, width]);



  const runInstall = useCallback(
    async (item: CircleCatalogItem, config?: Record<string, string>) => {
      setInstallBusyKind(item.kind);
      try {
        const s = await prepareChatApiSession();
        let catalogId = item.id;
        const resolved = await resolveCatalogItemId(s.userId, item.id, item.kind);
        if (!resolved) {
          Alert.alert(
            'Install failed',
            'Circle Studio is not on the server catalog yet. Restart the API or try again in a moment.'
          );
          return;
        }
        catalogId = resolved;
        const result = await withChatApiAuthRetry(() =>
          installCircleCatalogApi(s.userId, catalogId, config)
        );
        await loadCatalog();
        if (item.kind === 'web_console' && result.created) {
          setWebConsoleBenefitsOpen(true);
        }
      } catch (e) {
        if (item.kind !== V1_MINI_CIRCLE_KIND) {
          Alert.alert('Install failed', e instanceof Error ? e.message : String(e));
        }
      } finally {
        setInstallBusyKind(null);
      }
    },
    [loadCatalog]
  );

  const openInstall = useCallback(
    async (item: CircleCatalogItem, config?: Record<string, string>) => {
      const aiTarget = aiAssistantTargetFromMiniKind(item.kind, { mart: true });
      if (isOpenableMiniCircle(item.kind) && !(aiTarget && onOpenAiAssistantChat)) {
        setMiniCircleView(item.kind);
      }
      if (
        !config &&
        (MINI_CIRCLE_KINDS_NEEDING_NAME as readonly CircleCatalogKind[]).includes(item.kind)
      ) {
        setConfigSheetItem(item);
        return;
      }
      await runInstall(item, config);
      if (isMartRivennCanvasKind(item.kind)) {
        onOpenMiniCircle?.(item.kind);
        setMiniCircleView(null);
        return;
      }
      if (aiTarget && onOpenAiAssistantChat) {
        onOpenAiAssistantChat(aiTarget);
        setMiniCircleView(null);
      }
    },
    [runInstall, onOpenAiAssistantChat, onOpenMiniCircle]
  );

  const handleItemPress = useCallback((item: CircleCatalogItem) => {
    setProductDetailItem(item);
  }, []);

  const handleOpenExploreCircle = useCallback(
    (slug: string) => {
      setMiniCircleView(null);
      onOpenExploreCircle?.(slug);
    },
    [onOpenExploreCircle]
  );

  const isDark = theme.mode === 'dark';
  const headerIconBg = isDark ? 'rgba(34, 158, 217, 0.22)' : 'rgba(34, 158, 217, 0.14)';
  const headerIconBorder = isDark ? 'rgba(34, 158, 217, 0.45)' : 'rgba(34, 158, 217, 0.32)';

  const martHeader = (
    <AppScreenHeader
      titleLeading={<BrandedHeaderMark />}
      title={t('nav.mart')}
      end={
        <Pressable
          onPress={() => setSearchOpen(true)}
          style={({ pressed }) => [
            styles.martHeaderSearchBtn,
            {
              backgroundColor: headerIconBg,
              borderColor: headerIconBorder,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mart.searchPlaceholder')}
        >
          <Search size={20} color={theme.accent} strokeWidth={2.2} />
        </Pressable>
      }
    />
  );

  if (!isTabActive) return null;

  if (searchOpen) {
    return (
      <MartSearchScreen
        catalogItems={catalogItems}
        trendingItems={bestCirclesByTrend}
        recentItems={recentItems}
        onBack={() => setSearchOpen(false)}
        onSelectItem={(item) => {
          setSearchOpen(false);
          setProductDetailItem(item);
        }}
      />
    );
  }

  if (productDetailItem) {
    const suggestedForProduct = catalogItems
      .filter((c) => isMartMiniCircleKind(c.kind) && c.kind !== productDetailItem.kind)
      .slice(0, 8);
    return (
      <MartMiniCircleProductScreen
        seedItem={productDetailItem}
        trendingItems={bestCirclesByTrend}
        suggestedItems={suggestedForProduct}
        onBack={() => setProductDetailItem(null)}
        onSelectProduct={setProductDetailItem}
        onOpenMiniCircle={(kind) => {
          setProductDetailItem(null);
          setMiniCircleView(kind);
        }}
        onOpenAiAssistantChat={onOpenAiAssistantChat}
        onOpenPublisherProfile={onOpenUserProfile}
      />
    );
  }



  if (miniCircleView) {
    return (
      <MiniCircleRouterScreen
        kind={miniCircleView}
        onBack={() => setMiniCircleView(null)}
        onOpenChatAtMessage={onOpenChatAtMessage}
        onOpenPrivateCircle={onOpenPrivateCircle}
        onOpenAiSupport={onOpenAiSupport}
        onOpenAiAssistantChat={onOpenAiAssistantChat}
        onOpenExploreCircle={handleOpenExploreCircle}
        onOpenChat={onOpenChat}
      />
    );
  }



  if (!MART_ENABLED) {

    return (

      <View style={[styles.root, { backgroundColor: theme.bg }]}>

        {martHeader}

        <View style={styles.centered}>

          <Text style={{ color: theme.textMuted }}>{t('mart.comingSoon.body')}</Text>

        </View>

      </View>

    );

  }



  const topTabs: Array<{ id: 'for_you' | 'top_charts' | 'kids' | 'categories'; label: string }> = [
    { id: 'for_you', label: 'For you' },
    { id: 'top_charts', label: 'Top charts' },
    { id: 'kids', label: 'Kids' },
    { id: 'categories', label: 'Categories' },
  ];



  return (

    <View style={[styles.root, { backgroundColor: theme.bg }]}>

      {martHeader}

      <ScrollView

        contentContainerStyle={[

          styles.scroll,

          { paddingBottom: shellScrollPaddingBottom(Platform.OS) + 88 },

        ]}

        keyboardShouldPersistTaps="handled"

        showsVerticalScrollIndicator={false}

      >

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.playTabsRow}>
          {topTabs.map((tab) => {
            const active = activeTopTab === tab.id;
            return (
              <Pressable key={tab.id} onPress={() => setActiveTopTab(tab.id)} style={styles.playTab}>
                <Text style={[styles.playTabText, { color: active ? '#1d4ed8' : theme.text }]}>{tab.label}</Text>
                {active ? <View style={styles.playTabUnderline} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          ref={featuredScrollRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          snapToInterval={width - 32}
          decelerationRate="fast"
          contentContainerStyle={styles.featuredCarousel}
        >
          {carouselItems.map((item) => {
            const installed = installedKinds.has(item.kind);
            const busy = installBusyKind === item.kind;
            return (
              <View key={`${item.id}-featured`} style={[styles.heroSlide, { width: width - 32 }]}>
                <Pressable
                  onPress={() => handleItemPress(item)}
                  style={({ pressed }) => [
                    styles.playFeaturedCard,
                    { borderColor: theme.border, opacity: pressed ? 0.95 : 1 },
                  ]}
                >
                  <Image
                    source={miniCircleCoverImageSource(item)}
                    style={styles.playFeaturedImage}
                    contentFit="cover"
                  />
                  <View style={styles.playFeaturedOverlay}>
                    {installed ? <Text style={styles.playFeaturedBadge}>Recent</Text> : null}
                    <Text style={styles.playFeaturedTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  onPress={() => handleItemPress(item)}
                  style={({ pressed }) => [
                    styles.heroCircleRow,
                    { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.94 : 1 },
                  ]}
                >
                  <MiniCircleRowAvatar kind={item.kind} size={44} borderColor={theme.listAvatarBorder} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.heroCircleTitleRow}>
                      <Text style={[styles.heroCircleTitle, { color: theme.text }]} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <ChannelVerifiedBadge
                        size={13}
                        variant={item.verificationVariant || OFFICIAL_PUBLISHER_FALLBACK.verificationVariant}
                        interactive={false}
                      />
                    </View>
                    <Text style={[styles.heroCirclePub, { color: theme.textMuted }]} numberOfLines={1}>
                      {publisherName(item)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => void openInstall(item)}
                    disabled={busy}
                    style={({ pressed }) => [
                      styles.heroCircleCta,
                      {
                        backgroundColor: installed ? theme.surface : theme.accent,
                        borderColor: installed ? theme.border : theme.accent,
                        opacity: pressed || busy ? 0.85 : 1,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={installed ? `Open ${item.title}` : `Get ${item.title}`}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={installed ? theme.accent : '#fff'} />
                    ) : (
                      <Text style={[styles.heroCircleCtaText, { color: installed ? theme.accent : '#fff' }]}>
                        {installed ? 'Open' : 'Get'}
                      </Text>
                    )}
                  </Pressable>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.playCarouselDots}>
          {carouselItems.map((item, idx) => (
            <View
              key={`${item.id}-dot`}
              style={[styles.playDot, idx === carouselIndex % Math.max(1, carouselItems.length || 1) && styles.playDotActive]}
            />
          ))}
        </View>

        {bestCirclesByTrend.length > 0 ? (
          <>
            <View style={styles.sectionHead}>
              <TrendingUp color={theme.accent} size={18} strokeWidth={2.3} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Best circles by trend</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trendingRow}>
              {bestCirclesByTrend.map((item, idx) => (
                <Pressable
                  key={`${item.id}-best`}
                  onPress={() => handleItemPress(item)}
                  style={({ pressed }) => [
                    styles.bestTrendRow,
                    { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.92 : 1 },
                  ]}
                >
                  <Text style={[styles.bestTrendRank, { color: theme.accent }]}>#{idx + 1}</Text>
                  <MiniCircleRowAvatar kind={item.kind} size={34} borderColor={theme.listAvatarBorder} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.bestTrendName, { color: theme.text }]} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={[styles.bestTrendMeta, { color: theme.textMuted }]} numberOfLines={1}>
                      {formatUsesCount(installCountForItem(item))} installs
                    </Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </>
        ) : null}

        <View style={styles.playSuggestedHead}>
          <Text style={[styles.playSponsoredText, { color: theme.textMuted }]}>Sponsored</Text>
          <Text style={[styles.playSuggestedTitle, { color: theme.text }]}>Suggested for you</Text>
        </View>

        {suggestedItems.length === 0 ? (
          <Text style={[styles.empty, { color: theme.textMuted }]}>{t('mart.emptySearch')}</Text>
        ) : (
          <View style={styles.playList}>
            {suggestedItems.map((item) => (
              <Pressable
                key={`${item.id}-list`}
                onPress={() => handleItemPress(item)}
                style={({ pressed }) => [styles.playListRow, pressed && { opacity: 0.9 }]}
              >
                <MiniCircleRowAvatar kind={item.kind} size={54} borderColor={theme.listAvatarBorder} />
                <View style={styles.playListBody}>
                  <Text style={[styles.playListTitle, { color: theme.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={[styles.playListSub, { color: theme.textMuted }]} numberOfLines={1}>
                    Mini-circle Â· {item.slug.replace(/-/g, ' ')}
                  </Text>
                  <View style={styles.playListMetaRow}>
                    <View style={styles.playCreatorRow}>
                      <Text style={[styles.playCreatorName, { color: theme.textMuted }]} numberOfLines={1}>
                        {publisherName(item)}
                      </Text>
                      <ChannelVerifiedBadge
                        size={13}
                        variant={(item.verificationVariant || OFFICIAL_PUBLISHER_FALLBACK.verificationVariant)}
                        interactive={false}
                      />
                    </View>
                    {(item.reviewCount ?? 0) > 0 && item.avgRating != null ? (
                      <Text style={[styles.playListMetaPill, { color: theme.text }]}>
                        {item.avgRating.toFixed(1)} â˜…
                      </Text>
                    ) : null}
                    <Text style={[styles.playListMetaText, { color: theme.textMuted }]}>
                      {formatUsesCount(installCountForItem(item))} installs
                    </Text>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        )}

      </ScrollView>

      <MartInstallConfigSheet
        visible={configSheetItem != null}
        kind={configSheetItem?.kind ?? null}
        title={configSheetItem?.title ?? 'Install'}
        onClose={() => setConfigSheetItem(null)}
        onConfirm={(config) => {
          const item = configSheetItem;
          setConfigSheetItem(null);
          if (item) void runInstall(item, config);
        }}
      />
      <WebConsoleBenefitsSheet
        visible={webConsoleBenefitsOpen}
        onDismiss={() => setWebConsoleBenefitsOpen(false)}
      />
    </View>

  );

}



const styles = StyleSheet.create({

  root: { flex: 1 },

  scroll: {

    paddingHorizontal: 16,

    paddingTop: 4,

  },

  heroBanner: {

    borderRadius: 18,

    overflow: 'hidden',

    borderWidth: StyleSheet.hairlineWidth,

    marginBottom: 14,

    minHeight: 168,

  },

  heroImage: {

    ...StyleSheet.absoluteFillObject,

  },

  heroOverlay: {

    flex: 1,

    minHeight: 168,

    justifyContent: 'flex-end',

    padding: 16,

    backgroundColor: 'rgba(15, 23, 42, 0.42)',

  },

  heroTagRow: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 6,

    marginBottom: 6,

  },

  heroTag: {

    color: 'rgba(255,255,255,0.92)',

    fontSize: 12,

    fontWeight: '800',

    letterSpacing: 0.6,

    textTransform: 'uppercase',

  },

  heroTitle: {

    color: '#fff',

    fontSize: 22,

    fontWeight: '900',

    letterSpacing: -0.3,

    lineHeight: 26,

  },

  heroSub: {

    color: 'rgba(255,255,255,0.9)',

    fontSize: 13,

    fontWeight: '600',

    lineHeight: 18,

    marginTop: 4,

  },

  chipRow: {

    gap: 8,

    paddingBottom: 12,

  },

  chip: {

    borderRadius: 999,

    borderWidth: StyleSheet.hairlineWidth,

    paddingHorizontal: 14,

    paddingVertical: 8,

  },

  sectionHead: {

    flexDirection: 'row',

    alignItems: 'center',

    gap: 8,

    marginBottom: 10,

  },

  sectionTitle: {

    fontSize: 17,

    fontWeight: '900',

    letterSpacing: -0.2,

  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 8,
  },
  gridItem: {
    width: '48%',
    minWidth: 150,
  },

  trendingRow: {

    gap: 10,

    paddingBottom: 16,

  },
  storeRow: {
    gap: 12,
    paddingBottom: 16,
  },
  storeCard: {
    width: 230,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  storeCover: {
    width: '100%',
    height: 120,
  },
  storeBody: {
    padding: 12,
  },
  storeTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  storeDesc: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
    minHeight: 34,
  },
  storeMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  storeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  storeMetaText: {
    fontSize: 12,
    fontWeight: '700',
  },
  storeCta: {
    marginTop: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  storeCtaText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  feedbackList: {
    gap: 10,
    marginBottom: 8,
  },
  feedbackCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  feedbackHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  feedbackAuthor: {
    fontSize: 13,
    fontWeight: '800',
  },
  feedbackTarget: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  feedbackBody: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 6,
    fontWeight: '500',
  },
  trendMiniCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 3,
  },
  trendMiniRank: {
    fontSize: 12,
    fontWeight: '900',
  },
  trendMiniTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  trendMiniMeta: {
    fontSize: 12,
    fontWeight: '600',
  },
  playTabsRow: {
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#cbd5e1',
    marginBottom: 12,
    gap: 18,
  },
  playTab: {
    paddingBottom: 8,
  },
  playTabText: {
    fontSize: 16,
    fontWeight: '700',
  },
  playTabUnderline: {
    marginTop: 6,
    height: 3,
    borderRadius: 999,
    backgroundColor: '#1d4ed8',
  },
  featuredCarousel: {
    gap: 10,
    paddingBottom: 8,
  },
  heroSlide: {
    gap: 10,
  },
  playFeaturedCard: {
    height: 200,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  heroCircleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  heroCircleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  heroCircleTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  heroCirclePub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  heroCircleCta: {
    minWidth: 68,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  heroCircleCtaText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  playFeaturedImage: {
    width: '100%',
    height: '100%',
  },
  playFeaturedOverlay: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 14,
    gap: 8,
  },
  playFeaturedBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(31,41,55,0.85)',
    color: '#fef9c3',
    fontSize: 12,
    fontWeight: '800',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  playFeaturedTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 26,
    letterSpacing: -0.4,
  },
  playCarouselDots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 10,
  },
  playDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#cbd5e1',
  },
  playDotActive: {
    width: 16,
    backgroundColor: '#2563eb',
  },
  bestTrendRow: {
    minWidth: 220,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bestTrendRank: {
    fontSize: 12,
    fontWeight: '900',
    width: 22,
  },
  bestTrendName: {
    fontSize: 14,
    fontWeight: '800',
  },
  bestTrendMeta: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  playSuggestedHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
    marginBottom: 8,
    marginTop: 4,
  },
  playSponsoredText: {
    fontSize: 14,
    fontWeight: '700',
  },
  playSuggestedTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
    lineHeight: 22,
  },
  playList: {
    gap: 12,
  },
  playListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playListBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  playCreatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: 160,
  },
  playCreatorName: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 120,
  },
  playListTitle: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.15,
  },
  playListSub: {
    fontSize: 14,
    fontWeight: '500',
  },
  playListMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 3,
  },
  playListMetaPill: {
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: '#e2e8f0',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  playListMetaText: {
    fontSize: 12,
    fontWeight: '600',
  },

  empty: {

    textAlign: 'center',

    marginVertical: 24,

    fontSize: 14,

    lineHeight: 20,

  },

  centered: {

    flex: 1,

    alignItems: 'center',

    justifyContent: 'center',

    padding: 24,

  },

  martHeaderSearchBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },

});
