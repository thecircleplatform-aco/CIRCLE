import { Users, Zap } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import { avatarStyleForGender } from '../../lib/userGender';
import { horizontalRailScrollProps } from '../../lib/webVisualSafe';
import { ActivityWindowCountdown } from './SaleStyleCountdown';
import {
  exploreActivityWindowCopyKeys,
  formatActiveWithinAgo,
  type ExploreActivityWindow,
} from './exploreActiveWithin24h';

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
  members: DiscoverableDmUser[];
  activityWindow: ExploreActivityWindow;
  paddingHorizontal?: number;
  autoPlay?: boolean;
  onPressMember: (peerUserId: string) => void;
  onPrefetchMember?: (peerUserId: string) => void;
  onMessageMember?: (peerUserId: string) => void;
};

function memberRibbonLabel(user: DiscoverableDmUser, activeNowLabel: string): string {
  const at = user.lastActiveAt;
  if (!at || at <= 0) return user.activeToday ? activeNowLabel : activeNowLabel;
  if (Date.now() - at < 3_600_000) return activeNowLabel;
  return formatActiveWithinAgo(at);
}

function ActivePersonFlashCard({
  user,
  activeNowLabel,
  activityWindow,
  onPress,
  onPressIn,
}: {
  user: DiscoverableDmUser;
  activeNowLabel: string;
  activityWindow: ExploreActivityWindow;
  onPress: () => void;
  onPressIn?: () => void;
}) {
  const { theme } = useShellTheme();
  const fallback = avatarStyleForGender(user.gender);
  const initials = (user.displayName || '?').slice(0, 1).toUpperCase();
  const ribbon = memberRibbonLabel(user, activeNowLabel);
  const isHot =
    activityWindow === '24h' &&
    (Boolean(user.activeToday) ||
      (typeof user.lastActiveAt === 'number' &&
        user.lastActiveAt > 0 &&
        Date.now() - user.lastActiveAt < 3_600_000));

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.92 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={`${user.displayName}, ${ribbon}`}
    >
      <View style={[styles.imageShell, { backgroundColor: theme.surface2, borderColor: theme.borderSubtle }]}>
        {user.avatarUrl ? (
          <Image source={{ uri: user.avatarUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, styles.imageFallback, { backgroundColor: fallback.bg }]}>
            <Text style={[styles.imageLetter, { color: fallback.fg }]}>{fallback.glyph || initials}</Text>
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
        {user.displayName}
      </Text>
    </Pressable>
  );
}

/**
 * Personal chat discover — flash-sale style row (title + boxed countdown + people cards).
 */
export default function ExploreCirclesActive24hSections({
  members,
  activityWindow,
  paddingHorizontal = 16,
  autoPlay = true,
  onPressMember,
  onPrefetchMember,
  onMessageMember,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const copy = exploreActivityWindowCopyKeys(activityWindow);
  const sectionTitle = t(copy.membersTitle);
  const activeNowLabel = t('chats.discover.activeWindow.overlayActive');
  const is24h = activityWindow === '24h';

  const scrollRef = useRef<ScrollView>(null);
  const scrollIndexRef = useRef(0);
  const pausedRef = useRef(false);
  const viewportWRef = useRef(0);
  const maxScrollXRef = useRef(0);
  const [viewportW, setViewportW] = useState(0);

  const contentWidth = Math.max(0, members.length * CARD_STEP - CARD_GAP);
  const canAutoPlay = autoPlay && members.length >= AUTO_SCROLL_MIN;

  useEffect(() => {
    maxScrollXRef.current = Math.max(0, contentWidth - viewportWRef.current);
  }, [contentWidth, viewportW]);

  const scrollToIndex = useCallback(
    (index: number, animated: boolean) => {
      const clamped = Math.max(0, Math.min(index, members.length - 1));
      scrollIndexRef.current = clamped;
      const x = Math.min(clamped * CARD_STEP, maxScrollXRef.current);
      scrollRef.current?.scrollTo({ x, animated });
    },
    [members.length]
  );

  useEffect(() => {
    if (!canAutoPlay || viewportW <= 0 || members.length < AUTO_SCROLL_MIN) return undefined;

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
          scrollIndexRef.current >= members.length - 1 ||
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
  }, [canAutoPlay, members.length, scrollToIndex, viewportW]);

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

  const onCardPress = useCallback(
    (peerId: string) => {
      if (onMessageMember) {
        onMessageMember(peerId);
        return;
      }
      onPressMember(peerId);
    },
    [onMessageMember, onPressMember]
  );

  const renderCard = useCallback(
    (user: DiscoverableDmUser) => (
      <ActivePersonFlashCard
        key={user.peerUserId}
        user={user}
        activeNowLabel={activeNowLabel}
        activityWindow={activityWindow}
        onPress={() => onCardPress(user.peerUserId)}
        onPressIn={onPrefetchMember ? () => onPrefetchMember(user.peerUserId) : undefined}
      />
    ),
    [activeNowLabel, activityWindow, onCardPress, onPrefetchMember]
  );

  const TitleIcon = is24h ? Zap : Users;
  const titleIconColor = is24h ? '#f97316' : theme.accent;
  const titleIconFill = is24h ? '#fb923c' : undefined;

  return (
    <View style={[styles.wrap, { paddingHorizontal }]}>
      <View style={styles.headerRow}>
        <View style={styles.titleCluster}>
          <TitleIcon
            size={18}
            color={titleIconColor}
            fill={titleIconFill}
            strokeWidth={2}
          />
          <Text style={[styles.flashTitle, { color: theme.text }]} numberOfLines={1}>
            {sectionTitle}
          </Text>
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

      {members.length === 0 ? (
        <View
          style={[
            styles.emptyBox,
            { backgroundColor: theme.emptyBg, borderColor: theme.emptyBorder },
          ]}
        >
          <Text style={[styles.emptyText, { color: theme.emptyText }]}>
            {t('chats.discover.activeWindow.empty')}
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
            {members.map(renderCard)}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 6,
    marginBottom: 12,
    gap: 10,
  },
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
  countdownInFront: {
    marginLeft: 8,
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
  windowBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
  },
  railViewport: {
    marginHorizontal: -2,
  },
  rail: {
    gap: CARD_GAP,
    paddingRight: 4,
    paddingVertical: 2,
  },
  emptyBox: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  emptyText: {
    fontSize: 13,
    fontWeight: '500',
  },
  card: {
    width: CARD_W,
  },
  imageShell: {
    width: IMAGE_SIZE,
    height: IMAGE_SIZE,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  imageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageLetter: {
    fontSize: 32,
    fontWeight: '800',
  },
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
