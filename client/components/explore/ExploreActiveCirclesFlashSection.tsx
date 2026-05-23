import { TrendingUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';
import { horizontalRailScrollProps } from '../../lib/webVisualSafe';
import {
  exploreCircleTrendingWindowCopyKeys,
  formatCircleTrendingRibbon,
} from './exploreActiveCircles';
import type { ExploreActivityWindow } from './exploreActiveWithin24h';
import { ActivityWindowCountdown } from './SaleStyleCountdown';

const CARD_W = 108;
const IMAGE_SIZE = 108;
const CARD_GAP = 10;
const CARD_STEP = CARD_W + CARD_GAP;
const TIMER_RED = '#e11d48';
const AUTO_SCROLL_MIN = 3;
const SCROLL_MIN_MS = 2800;
const SCROLL_MAX_MS = 4800;

function randomBetween(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

type Props = {
  circles: DiscoverCircle[];
  activityWindow: ExploreActivityWindow;
  paddingHorizontal?: number;
  autoPlay?: boolean;
  onPressCircle: (circle: DiscoverCircle) => void;
  onPrefetchCircle?: (circle: DiscoverCircle) => void;
};

function ActiveCircleFlashCard({
  circle,
  activityWindow,
  rank,
  ribbonLabels,
  onPress,
  onPressIn,
}: {
  circle: DiscoverCircle;
  activityWindow: ExploreActivityWindow;
  rank: number;
  ribbonLabels: { hot: string; trending: string; top: string };
  onPress: () => void;
  onPressIn?: () => void;
}) {
  const { theme } = useShellTheme();
  const letter = (circle.title || 'C').trim().slice(0, 1).toUpperCase();
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: circle.iconUrl,
    bannerUrl: circle.bannerUrl,
    title: circle.title,
    slug: circle.slug,
  });
  const ribbon = formatCircleTrendingRibbon(circle, activityWindow, rank, ribbonLabels);
  const isHot =
    activityWindow === '24h' &&
    (rank === 0 ||
      (typeof circle.lastActivityAt === 'number' &&
        circle.lastActivityAt > 0 &&
        Date.now() - circle.lastActivityAt < 3_600_000));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${circle.title}, ${ribbon}`}
    >
      <View style={[styles.imageShell, { backgroundColor: theme.surface2, borderColor: theme.borderSubtle }]}>
        {avatarUri ? (
          <Image source={{ uri: avatarUri }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, styles.imageFallback, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.imageLetter, { color: theme.accent }]}>{letter}</Text>
          </View>
        )}
        <View style={styles.imageOverlay}>
          <Text style={styles.overlayText} numberOfLines={1}>
            {ribbon}
          </Text>
        </View>
        {isHot ? <View style={styles.livePip} /> : null}
      </View>
      <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={2}>
        {circle.title}
      </Text>
    </Pressable>
  );
}

/** Public circles discover — flash row aligned with personal active section. */
export default function ExploreActiveCirclesFlashSection({
  circles,
  activityWindow,
  paddingHorizontal = 16,
  autoPlay = true,
  onPressCircle,
  onPrefetchCircle,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const copy = exploreCircleTrendingWindowCopyKeys(activityWindow);
  const sectionTitle = t(copy.membersTitle);
  const windowScope = copy.windowScope ? t(copy.windowScope) : undefined;
  const ribbonLabels = useMemo(
    () => ({
      hot: t('explore.circles.trending.ribbonHot'),
      trending: t('explore.circles.trending.ribbon'),
      top: t('explore.circles.trending.ribbonTop'),
    }),
    [t]
  );
  const is24h = activityWindow === '24h';

  const scrollRef = useRef<ScrollView>(null);
  const scrollIndexRef = useRef(0);
  const pausedRef = useRef(false);
  const viewportWRef = useRef(0);
  const maxScrollXRef = useRef(0);
  const [viewportW, setViewportW] = useState(0);

  const contentWidth = Math.max(0, circles.length * CARD_STEP - CARD_GAP);
  const canAutoPlay = autoPlay && circles.length >= AUTO_SCROLL_MIN;

  useEffect(() => {
    maxScrollXRef.current = Math.max(0, contentWidth - viewportWRef.current);
  }, [contentWidth, viewportW]);

  const scrollToIndex = useCallback(
    (index: number, animated: boolean) => {
      const clamped = Math.max(0, Math.min(index, circles.length - 1));
      scrollIndexRef.current = clamped;
      const x = Math.min(clamped * CARD_STEP, maxScrollXRef.current);
      scrollRef.current?.scrollTo({ x, animated });
    },
    [circles.length]
  );

  useEffect(() => {
    if (!canAutoPlay || viewportW <= 0 || circles.length < AUTO_SCROLL_MIN) return undefined;

    let scrollTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const scheduleScroll = () => {
      if (cancelled) return;
      scrollTimer = setTimeout(() => {
        if (cancelled) return;
        if (pausedRef.current) {
          scheduleScroll();
          return;
        }
        const atEnd =
          scrollIndexRef.current >= circles.length - 1 ||
          scrollIndexRef.current * CARD_STEP >= maxScrollXRef.current - 4;
        if (atEnd) {
          scrollToIndex(0, true);
        } else {
          scrollToIndex(scrollIndexRef.current + 1, true);
        }
        scheduleScroll();
      }, randomBetween(SCROLL_MIN_MS, SCROLL_MAX_MS));
    };

    const boot = setTimeout(scheduleScroll, randomBetween(1200, 2200));

    return () => {
      cancelled = true;
      clearTimeout(boot);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, [canAutoPlay, circles.length, scrollToIndex, viewportW]);

  const onViewportLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      viewportWRef.current = w;
      setViewportW(w);
      maxScrollXRef.current = Math.max(0, contentWidth - w);
    },
    [contentWidth]
  );

  const onScrollEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollIndexRef.current = Math.round(e.nativeEvent.contentOffset.x / CARD_STEP);
  }, []);

  const pauseAuto = useCallback(() => {
    pausedRef.current = true;
  }, []);
  const resumeAuto = useCallback(() => {
    pausedRef.current = false;
  }, []);

  const titleIconColor = is24h ? '#f97316' : theme.accent;

  return (
    <View style={[styles.wrap, { paddingHorizontal }]}>
      <View style={styles.headerRow}>
        <View style={styles.titleCluster}>
          <TrendingUp size={18} color={titleIconColor} strokeWidth={2.4} />
          <Text style={[styles.flashTitle, { color: theme.text }]} numberOfLines={1}>
            {sectionTitle}
          </Text>
          {windowScope ? (
            <View style={[styles.scopePill, { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 }]}>
              <Text style={[styles.scopePillText, { color: theme.textSecondary }]}>{windowScope}</Text>
            </View>
          ) : null}
          {copy.showCountdown ? (
            <View style={styles.countdownInFront}>
              <ActivityWindowCountdown window={activityWindow} />
            </View>
          ) : null}
        </View>

        {!copy.showCountdown && copy.windowBadge ? (
          <View style={[styles.windowBadge, { backgroundColor: TIMER_RED }]}>
            <Text style={styles.windowBadgeText}>{t(copy.windowBadge)}</Text>
          </View>
        ) : null}
      </View>

      {circles.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: theme.emptyBg, borderColor: theme.emptyBorder },
          ]}
        >
          <Text style={[styles.emptyText, { color: theme.emptyText }]}>
            {t('explore.circles.trending.empty')}
          </Text>
        </View>
      ) : (
        <View onLayout={onViewportLayout} style={styles.railViewport}>
          <ScrollView
            ref={scrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rail}
            nestedScrollEnabled
            onScrollBeginDrag={canAutoPlay ? pauseAuto : undefined}
            onScrollEndDrag={canAutoPlay ? resumeAuto : undefined}
            onMomentumScrollEnd={onScrollEnd}
            {...horizontalRailScrollProps()}
          >
            {circles.map((circle, index) => (
              <ActiveCircleFlashCard
                key={circle.circleId}
                circle={circle}
                activityWindow={activityWindow}
                rank={index}
                ribbonLabels={ribbonLabels}
                onPress={() => onPressCircle(circle)}
                onPressIn={onPrefetchCircle ? () => onPrefetchCircle(circle) : undefined}
              />
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 6, marginBottom: 12, gap: 10 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 8,
    minHeight: 36,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
    flexWrap: 'nowrap',
  },
  scopePill: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  scopePillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  countdownInFront: {
    marginLeft: 6,
    flexShrink: 0,
    zIndex: 2,
    elevation: 2,
  },
  flashTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
    flexShrink: 1,
    minWidth: 0,
  },
  windowBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  windowBadgeText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  railViewport: { marginHorizontal: -2 },
  rail: { gap: CARD_GAP, paddingRight: 4, paddingVertical: 2 },
  emptyBox: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, padding: 14 },
  emptyText: { fontSize: 13, fontWeight: '500' },
  card: { width: CARD_W },
  imageShell: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  imageLetter: { fontSize: 32, fontWeight: '800' },
  imageOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  overlayText: {
    color: '#f8fafc',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  livePip: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: '#fff',
  },
  cardName: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.15,
    width: CARD_W,
    lineHeight: 17,
  },
});
