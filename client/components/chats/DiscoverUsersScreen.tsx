import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  ArrowLeft,
  Bell,
  ChevronUp,
  Plus,
  Search,
  SlidersHorizontal,
  Compass,
  Sparkles,
  Users,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { BrandedTopBar } from '../shell';
import CircleLogo from '../CircleLogo';
import { BlurChrome } from '../ui/BlurChrome';
import { SHELL_FLOATING_NAV_BODY_H, shellScrollPaddingBottom } from '../../lib/shellLayout';
import { DiscoverPersonList } from '../explore/DiscoverPersonCard';
import DiscoverPersonCardSwipeable from '../explore/DiscoverPersonCardSwipeable';
import DiscoverUsersFilterSheet from '../explore/DiscoverUsersFilterSheet';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useDiscoverUsersFilters } from '../../hooks/useDiscoverUsersFilters';
import { useDiscoverUserRowActions } from '../../hooks/useDiscoverUserRowActions';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import { pinExploreCirclesFirst } from '../../lib/circleVerified';
import { CircleProfileModal } from '../CircleProfileModal';
import { PublicCircleScreenCaptureAllow } from '../explore/PublicCircleScreenCaptureAllow';
import { UserProfileModal } from '../UserProfileModal';
import {
  discoverCirclesApi,
  discoverUsersForDmApi,
  type DiscoverCircle,
  type DiscoverableDmUser,
  type PublicUserProfile,
} from '../../lib/circleSpacesApi';
import {
  discoverUserToPublicProfilePreview,
  prefetchUserPublicProfile,
} from '../../lib/discoverProfilePreview';
import { ensureSession } from '../../lib/circleSession';
import { ExploreAiMatchOrbit } from '../explore/ExploreAiMatchOrbit';
import ExploreBestMatchRail from '../explore/ExploreBestMatchRail';
import ExploreSearchInterestHint, { collectInterestHints } from '../explore/ExploreSearchInterestHint';
import ExploreSearchLiveSuggestions from '../explore/ExploreSearchLiveSuggestions';
import { circleMatchesExploreSearch } from '../../lib/exploreCircleSearch';
import {
  horizontalRailScrollProps,
  isMobileWeb,
  feedScrollRemoveClippedSubviews,
  mobileWebCompositorSafe,
  mobileWebDisableNestedHScroll,
  mobileWebScrollContain,
  nativeAndroidGpuSafe,
  preferGpuSafeChrome,
  webBackdropBlurCss,
  webOnlyBoxShadow,
} from '../../lib/webVisualSafe';
import { DiscoverScreenCaptureGuard } from '../explore/DiscoverScreenCaptureGuard';
import ExploreActiveCirclesFlashSection from '../explore/ExploreActiveCirclesFlashSection';
import ExploreCirclesActive24hSections from '../explore/ExploreCirclesActive24hSections';
import DiscoverEveryoneCircleBrowseBody from '../explore/DiscoverEveryoneCircleBrowseBody';
import { pickTrendingCirclesWithFallback } from '../explore/exploreActiveCircles';
import { sortEveryoneBrowseCircles } from '../explore/exploreEveryoneCircleBrowse';
import ExploreEveryoneBrowseToolbar from '../explore/ExploreEveryoneBrowseToolbar';
import DiscoverEveryoneBrowseBody from '../explore/DiscoverEveryoneBrowseBody';
import {
  sortEveryoneBrowseUsers,
  type EveryoneBrowseLayout,
  type EveryoneBrowseSort,
} from '../explore/exploreEveryoneBrowse';
import { pickActiveMembersWithFallback } from '../explore/exploreActiveWithin24h';
import ExploreSegmentSwitcher from '../explore/ExploreSegmentSwitcher';
import ExploreStickySearchReveal from '../explore/ExploreStickySearchReveal';
import { circleInfoPreviewFromDiscover, prefetchCircleContext } from '../../lib/circleInfoPreview';
import {
  readExploreDiscoverCache,
  hydrateExploreDiscoverCache,
  warmExploreDiscoverCache,
  writeExploreDiscoverCache,
} from '../../lib/exploreDiscoverCache';
import { motionEaseOut, motionMs } from '../../lib/appMotion';
import { explorePageBackground } from '../profile/youPageColors';

type ExploreSegment = 'people' | 'circles';

type Props = {
  userId: string | null;
  /** Main Explore tab uses `tab`; Chats overlay uses `overlay`. */
  variant?: 'tab' | 'overlay';
  segment?: ExploreSegment;
  onSegmentChange?: (segment: ExploreSegment) => void;
  onBack?: () => void;
  onOpenedDm: (peerUserId: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenCircle?: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string, preview?: import('../../lib/circleInfoPreview').CircleInfoPreview) => void;
  /** Opens new chat by user ID (e.g. FindUserByIdModal); shown as + in the top bar. */
  onNewChat?: () => void;
  /** False when the Explore tab is hidden but still mounted (stops rails / prefetch). */
  isTabActive?: boolean;
};

const EXPLORE_GRADIENT = ['#3b82f6', '#6366f1', '#a855f7'] as const;
/** Scroll range where sticky search eases closed (px). */
const EXPLORE_SEARCH_REVEAL_DISTANCE = 72;
const EXPLORE_SEARCH_COLLAPSE_Y = EXPLORE_SEARCH_REVEAL_DISTANCE;
const EXPLORE_SCROLL_TOP_Y = 96;

/**
 * Binary isolation (0=off). 1=hide lower scroll + overlays. 2=hide sticky chrome + upper scroll.
 * Halve until crash localizes; keep at 0 for production.
 */
/** @see EXPLORE_BINARY_ISOLATION — set 1 or 2 only while bisecting a11y crashes. */
const EXPLORE_BINARY_ISOLATION: 0 | 1 | 2 = 0;

/** Web tab horizontal inset; native tab lists go edge-to-edge (SafeArea is on AppShell). */
const EXPLORE_TAB_PAD_H = 16;
/** Native tab: flush person rows to screen edges. */
const EXPLORE_TAB_HEADER_PAD_H = 0;

function exploreTabHeaderTopPad(insetsTop: number, isTab: boolean): number {
  if (!isTab) return 10;
  if (Platform.OS === 'web') return Math.max(insetsTop, 8);
  return 6;
}

function exploreTabListPadH(isTab: boolean): number {
  if (!isTab) return 14;
  return Platform.OS === 'web' ? EXPLORE_TAB_PAD_H : 0;
}

function exploreTabHeaderPadH(isTab: boolean): number {
  if (!isTab) return 8;
  return Platform.OS === 'web' ? EXPLORE_TAB_PAD_H : EXPLORE_TAB_HEADER_PAD_H;
}

function formatInterestLine(interests: string[] | undefined): string {
  const items = (interests || []).filter(Boolean).slice(0, 2);
  return items.join(' • ');
}

export default function DiscoverUsersScreen({
  userId,
  variant = 'overlay',
  segment: segmentProp,
  onSegmentChange,
  onBack,
  onOpenedDm,
  onOpenUserProfile,
  onOpenCircle,
  onOpenCircleInfo,
  onNewChat,
  isTabActive = true,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isTab = variant === 'tab';
  const pageCanvas = explorePageBackground(theme.mode);
  const peopleListEdgeToEdge = isTab && Platform.OS !== 'web';
  const [query, setQuery] = useState('');
  const [everyoneBrowseSort, setEveryoneBrowseSort] = useState<EveryoneBrowseSort>('recommended');
  const [everyoneBrowseLayout, setEveryoneBrowseLayout] = useState<EveryoneBrowseLayout>('list');
  const [circlesBrowseSort, setCirclesBrowseSort] = useState<EveryoneBrowseSort>('recommended');
  const [circlesBrowseLayout, setCirclesBrowseLayout] = useState<EveryoneBrowseLayout>('list');
  const [segmentInternal, setSegmentInternal] = useState<ExploreSegment>('people');
  const segment = segmentProp ?? segmentInternal;
  const setSegment = useCallback(
    (next: ExploreSegment) => {
      setSegmentInternal(next);
      onSegmentChange?.(next);
    },
    [onSegmentChange]
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);
  const [circles, setCircles] = useState<DiscoverCircle[]>([]);
  const [circlesCatalog, setCirclesCatalog] = useState<DiscoverCircle[]>([]);
  const [circlesLoading, setCirclesLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [aiMatchOpen, setAiMatchOpen] = useState(false);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profilePreview, setProfilePreview] = useState<PublicUserProfile | null>(null);
  const [profileCircle, setProfileCircle] = useState<DiscoverCircle | null>(null);
  const [scrollY, setScrollY] = useState(0);
  const [searchRevealPinned, setSearchRevealPinned] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const circlesEveryoneRef = useRef<View>(null);
  const searchInputRef = useRef<TextInput>(null);
  const exploreScrollY = useSharedValue(0);
  const userFilters = useDiscoverUsersFilters(userId);
  const rowActions = useDiscoverUserRowActions({
    userId,
    onOpenedDm,
    onUsersPatch: setUsers,
  });

  const loadUsers = useCallback(
    async (searchRaw: string) => {
      if (!userId) return;
      const q = searchRaw.trim();
      const showBlockingLoader = users.length === 0;
      if (showBlockingLoader) {
        setLoading(true);
        setError(null);
      }
      try {
        const apiQ = userFilters.apiQuery;
        const rows = await discoverUsersForDmApi(userId, {
          limit: 60,
          search: q,
          country: apiQ.country,
          gender: apiQ.gender,
          language: apiQ.language,
        });
        setUsers(rows);
        if (!q) writeExploreDiscoverCache(userId, { users: rows });
      } catch (e) {
        if (showBlockingLoader) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (showBlockingLoader) setLoading(false);
      }
    },
    [userFilters.apiQuery, userId, users.length]
  );

  const loadCircles = useCallback(
    async (searchRaw: string) => {
      if (!userId) return;
      const q = searchRaw.trim();
      const hasCachedCircles = circles.length > 0 || circlesCatalog.length > 0;
      const showBlockingLoader = !hasCachedCircles;
      if (showBlockingLoader) setCirclesLoading(true);
      try {
        const rows = await discoverCirclesApi(userId, {
          limit: 100,
          search: q || undefined,
        });
        setCircles(rows);
        if (!q && rows.length > 0) {
          setCirclesCatalog(rows);
          writeExploreDiscoverCache(userId, { circles: rows, circlesCatalog: rows });
        } else if (!q) {
          writeExploreDiscoverCache(userId, { circles: rows });
        }
      } catch {
        if (showBlockingLoader) setCircles([]);
      } finally {
        if (showBlockingLoader) setCirclesLoading(false);
      }
    },
    [circles.length, circlesCatalog.length, userId]
  );

  useEffect(() => {
    if (!userId) return;
    void hydrateExploreDiscoverCache(userId).then(() => {
      const cached = readExploreDiscoverCache(userId, { allowStale: true });
      if (!cached) {
        warmExploreDiscoverCache(userId);
        return;
      }
      if (cached.users.length > 0) setUsers(cached.users);
      if (cached.circles.length > 0) setCircles(cached.circles);
      if (cached.circlesCatalog.length > 0) setCirclesCatalog(cached.circlesCatalog);
      setLoading(false);
      setCirclesLoading(false);
    });
  }, [userId]);

  /** Debounce search — only hits the active segment (avoids double API on every keystroke). */
  useEffect(() => {
    if (!userId) return;
    const id = setTimeout(() => {
      if (segment === 'people') void loadUsers(query);
      else void loadCircles(query);
    }, 220);
    return () => clearTimeout(id);
  }, [userId, userFilters.apiQuery, query, loadUsers, loadCircles, segment]);

  /** Preload the inactive segment once after switching tabs. */
  useEffect(() => {
    if (!userId || !isTab) return;
    if (segment === 'people' && circles.length === 0 && circlesCatalog.length === 0) {
      void loadCircles('');
    } else if (segment === 'circles' && users.length === 0) {
      void loadUsers('');
    }
  }, [segment, userId, isTab, circles.length, circlesCatalog.length, users.length, loadCircles, loadUsers]);

  useEffect(() => {
    if (rowActions.actionError) setError(rowActions.actionError);
  }, [rowActions.actionError]);

  const canSearch = useMemo(() => !loading && Boolean(userId), [loading, userId]);

  const filteredUsers = useMemo(() => userFilters.filterUsers(users), [userFilters, users]);
  const rankedUsers = useMemo(() => {
    const now = Date.now();
    return [...filteredUsers].sort((a, b) => {
      const aScore =
        (a.activeToday ? 12 : 0) +
        (a.lastActiveAt ? Math.max(0, 8 - Math.floor((now - a.lastActiveAt) / 36e5)) : 0) +
        Math.min(8, (a.interests?.length || 0) * 2) +
        (a.translationLang ? 2 : 0);
      const bScore =
        (b.activeToday ? 12 : 0) +
        (b.lastActiveAt ? Math.max(0, 8 - Math.floor((now - b.lastActiveAt) / 36e5)) : 0) +
        Math.min(8, (b.interests?.length || 0) * 2) +
        (b.translationLang ? 2 : 0);
      return bScore - aScore;
    });
  }, [filteredUsers]);
  const bestMatches = useMemo(() => rankedUsers.slice(0, 8), [rankedUsers]);

  useEffect(() => {
    if (!userId || !isTabActive) return;
    bestMatches.slice(0, 6).forEach((u) => prefetchUserPublicProfile(userId, u.peerUserId));
  }, [userId, bestMatches, isTabActive]);

  const activeNowUsers = useMemo(
    () => filteredUsers.filter((u) => Boolean(u.activeToday)).slice(0, 6),
    [filteredUsers]
  );
  const activeCards = useMemo(() => {
    const top = new Set(bestMatches.map((u) => u.peerUserId));
    const pool = (activeNowUsers.length > 0 ? activeNowUsers : rankedUsers).filter((u) => !top.has(u.peerUserId));
    return pool.slice(0, 12);
  }, [activeNowUsers, rankedUsers, bestMatches]);

  const browseUsers = useMemo(() => {
    const top = new Set(bestMatches.map((u) => u.peerUserId));
    return filteredUsers.filter((u) => !top.has(u.peerUserId));
  }, [bestMatches, filteredUsers]);

  const sortedBrowseUsers = useMemo(
    () => sortEveryoneBrowseUsers(browseUsers, everyoneBrowseSort),
    [browseUsers, everyoneBrowseSort]
  );

  const filteredCircles = useMemo(() => {
    const q = query.trim();
    const byId = new Map<string, DiscoverCircle>();
    for (const c of circlesCatalog) byId.set(c.circleId, c);
    for (const c of circles) byId.set(c.circleId, c);
    const pool = q ? [...byId.values()] : circles.length > 0 ? circles : [...byId.values()];
    const rows = pool.filter((c) => circleMatchesExploreSearch(c, query));
    return pinExploreCirclesFirst([...rows].sort((a, b) => b.lastActivityAt - a.lastActivityAt));
  }, [circles, circlesCatalog, query]);

  const bestCircles = useMemo(
    () =>
      [...filteredCircles].sort((a, b) => b.memberCount - a.memberCount || b.lastActivityAt - a.lastActivityAt).slice(0, 10),
    [filteredCircles]
  );

  const trendingCirclesPick = useMemo(
    () => pickTrendingCirclesWithFallback(filteredCircles, { limit: 16, minResults: 1 }),
    [filteredCircles]
  );

  /** Full directory (same pool as search); rails are highlights only — match Personal everyone list. */
  const sortedBrowseCircles = useMemo(
    () => sortEveryoneBrowseCircles(filteredCircles, circlesBrowseSort),
    [filteredCircles, circlesBrowseSort]
  );

  const activeMembersPick = useMemo(
    () => pickActiveMembersWithFallback(filteredUsers, { limit: 16, minResults: 1 }),
    [filteredUsers]
  );

  useEffect(() => {
    if (!userId || !isTabActive || segment !== 'people') return;
    activeMembersPick.members.slice(0, 8).forEach((u) => prefetchUserPublicProfile(userId, u.peerUserId));
  }, [userId, isTabActive, segment, activeMembersPick.members]);

  useEffect(() => {
    if (!userId || !isTabActive || segment !== 'circles') return;
    trendingCirclesPick.circles.slice(0, 8).forEach((c) =>
      prefetchCircleContext(userId, c.slug || c.circleId)
    );
  }, [userId, isTabActive, segment, trendingCirclesPick.circles]);

  const orbitCandidates = useMemo(() => rankedUsers.slice(0, 32), [rankedUsers]);
  const [orbitDisplayNodes, setOrbitDisplayNodes] = useState<DiscoverableDmUser[]>([]);

  useEffect(() => {
    if (!userId || !aiMatchOpen) return;
    orbitDisplayNodes.forEach((u) => prefetchUserPublicProfile(userId, u.peerUserId));
  }, [userId, aiMatchOpen, orbitDisplayNodes]);

  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [viewerFirstName, setViewerFirstName] = useState('You');

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void ensureSession().then((s) => {
      if (cancelled) return;
      setViewerAvatarUrl(s.avatarUrl ?? null);
      const name = String(s.displayName || '').trim().split(/\s+/)[0];
      setViewerFirstName(name || 'You');
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const ringColors = ['#38bdf8', '#818cf8', '#c084fc', '#22d3ee', '#a78bfa', '#34d399', '#f472b6'];

  const searchInterestHints = useMemo(() => {
    if (segment === 'circles') {
      const topics = circles.flatMap((c) => {
        const bits = [c.title, c.rulesText || ''].join(' ').split(/[\s,•|/]+/);
        return bits.filter((b) => b.length > 2);
      });
      return collectInterestHints([topics]);
    }
    return collectInterestHints(rankedUsers.map((u) => u.interests));
  }, [circles, rankedUsers, segment]);

  const searchPlaceholder =
    segment === 'circles' && isTab
      ? t('explore.search.circlesPlaceholder')
      : isTab
        ? t('explore.search.placeholder')
        : t('discoverUsers.search.placeholder');

  const openCircle = useCallback(
    (circle: DiscoverCircle) => {
      const id = circle.slug || circle.circleId;
      if (circle.isMember && onOpenCircle) {
        onOpenCircle(id);
        return;
      }
      if (isTab) {
        if (userId) prefetchCircleContext(userId, id);
        setProfileCircle(circle);
        return;
      }
      if (onOpenCircleInfo) {
        onOpenCircleInfo(id, circleInfoPreviewFromDiscover(circle));
        return;
      }
      if (onOpenCircle) onOpenCircle(id);
    },
    [isTab, onOpenCircle, onOpenCircleInfo, userId]
  );

  const openCircleProfile = useCallback(
    (circle: DiscoverCircle) => {
      if (userId) prefetchCircleContext(userId, circle.slug || circle.circleId);
      if (isTab) {
        setProfileCircle(circle);
        return;
      }
      openCircle(circle);
    },
    [isTab, openCircle, userId]
  );

  const prefetchCircle = useCallback(
    (circle: DiscoverCircle) => {
      if (userId) prefetchCircleContext(userId, circle.slug || circle.circleId);
    },
    [userId]
  );

  const everyoneCircleBrowseActions = useMemo(
    () => ({
      onPress: openCircleProfile,
    }),
    [openCircleProfile]
  );

  function circleHeatPercent(circle: DiscoverCircle, index: number): number {
    const memberBoost = Math.min(18, Math.floor(circle.memberCount / 2));
    const activityBoost = circle.lastActivityAt > Date.now() - 86_400_000 ? 10 : 0;
    return Math.max(61, Math.min(98, 72 + memberBoost + activityBoost - index * 2));
  }

  function matchPercentFor(user: DiscoverableDmUser, index: number): number {
    const base = 68;
    const interestBoost = Math.min(20, (user.interests?.length || 0) * 4);
    const activeBoost = user.activeToday ? 8 : 0;
    return Math.max(61, Math.min(98, base + interestBoost + activeBoost - index * 2));
  }

  const openPerson = useCallback(
    (peerUserId: string) => {
      if (userId) prefetchUserPublicProfile(userId, peerUserId);
      if (onOpenUserProfile) {
        onOpenUserProfile(peerUserId);
        return;
      }
      if (isTab) {
        const row =
          users.find((u) => u.peerUserId === peerUserId) ||
          rankedUsers.find((u) => u.peerUserId === peerUserId);
        setProfilePreview(row && userId ? discoverUserToPublicProfilePreview(row, userId) : null);
        setProfileUserId(peerUserId);
        return;
      }
      void rowActions.openMessage(peerUserId);
    },
    [isTab, onOpenUserProfile, rankedUsers, rowActions, userId, users]
  );

  const prefetchPerson = useCallback(
    (peerUserId: string) => {
      if (userId) prefetchUserPublicProfile(userId, peerUserId);
    },
    [userId]
  );

  const everyoneBrowseActions = useMemo(
    () => ({
      onPress: openPerson,
      onMessage: (peerId: string) => void rowActions.openMessage(peerId),
      isFollowing: rowActions.isFollowing,
      openingPeerId: rowActions.openingPeerId,
    }),
    [openPerson, rowActions]
  );

  const scrollBottomPad = shellScrollPaddingBottom('floatingNav', insets.bottom, isTab ? 28 : 36);
  const tabSearchPinnedOpen =
    segment === 'circles' ||
    scrollY < EXPLORE_SEARCH_REVEAL_DISTANCE - 2 ||
    searchRevealPinned;
  const showTabSearchBar = isTab && tabSearchPinnedOpen;
  const showFloatingSearchFab =
    isTab &&
    segment !== 'circles' &&
    scrollY >= EXPLORE_SEARCH_REVEAL_DISTANCE &&
    !searchRevealPinned;
  const showScrollTopFab = isTab && scrollY > EXPLORE_SCROLL_TOP_Y;
  const floatChromeBottom = SHELL_FLOATING_NAV_BODY_H + Math.max(insets.bottom, 8) + 14;

  const searchFabProgress = useSharedValue(showFloatingSearchFab ? 1 : 0);
  const scrollTopFabProgress = useSharedValue(showScrollTopFab ? 1 : 0);
  useEffect(() => {
    searchFabProgress.value = withTiming(showFloatingSearchFab ? 1 : 0, {
      duration: showFloatingSearchFab ? motionMs.enter : motionMs.exit,
      easing: motionEaseOut,
    });
  }, [searchFabProgress, showFloatingSearchFab]);
  useEffect(() => {
    scrollTopFabProgress.value = withTiming(showScrollTopFab ? 1 : 0, {
      duration: showScrollTopFab ? motionMs.enter : motionMs.exit,
      easing: motionEaseOut,
    });
  }, [scrollTopFabProgress, showScrollTopFab]);
  const searchFabAnimStyle = useAnimatedStyle(() => ({
    opacity: searchFabProgress.value,
    transform: [{ scale: 0.88 + searchFabProgress.value * 0.12 }],
  }));
  const scrollTopFabAnimStyle = useAnimatedStyle(() => ({
    opacity: scrollTopFabProgress.value,
    transform: [{ scale: 0.88 + scrollTopFabProgress.value * 0.12 }],
  }));
  const listPadH = exploreTabListPadH(isTab);
  const headerPadH = exploreTabHeaderPadH(isTab);
  const exploreRailCinematic = isTab && isTabActive;
  const exploreRailAutoPlay = isTabActive;
  const gpuSafe = preferGpuSafeChrome();
  const avatarRingStyle = (ringColor: string) =>
    preferGpuSafeChrome() || nativeAndroidGpuSafe()
      ? { borderColor: ringColor }
      : { borderColor: ringColor, shadowColor: ringColor };

  const renderPersonOrbitChip = (user: DiscoverableDmUser, index: number, flatCanvas = false) => {
    const percent = matchPercentFor(user, index);
    const ringColor = ringColors[index % ringColors.length];
    const interestLine = formatInterestLine(user.interests);
  return (
                <Pressable
                  key={user.peerUserId}
                  onPress={() => openPerson(user.peerUserId)}
                  onPressIn={() => prefetchPerson(user.peerUserId)}
                  style={({ pressed }) => [
          styles.matchChip,
          isTab && !flatCanvas && styles.matchChipTab,
          isTab && flatCanvas && styles.matchChipCanvas,
          {
            borderColor: flatCanvas ? theme.inputBorder : 'rgba(124,58,237,0.22)',
            backgroundColor: flatCanvas
              ? theme.mode === 'dark'
                ? theme.surface2
                : theme.inputBg
              : theme.mode === 'dark'
                ? theme.surface
                : '#ffffff',
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={[styles.matchPctBadge, { backgroundColor: ringColor }]}>
          <Text style={styles.matchPctBadgeText}>{percent}%</Text>
        </View>
        <View style={[styles.matchAvatarRing, avatarRingStyle(ringColor)]}>
          {user.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.matchAvatar} />
          ) : (
            <View style={[styles.matchAvatar, styles.matchAvatarFallback, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.matchAvatarFallbackText, { color: theme.accent }]}>
                {(user.displayName || '?').slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}
          {user.activeToday ? <View style={styles.liveDot} /> : null}
        </View>
        <Text numberOfLines={1} style={[styles.matchName, { color: theme.text }]}>
          {user.displayName}
        </Text>
        {interestLine ? (
          <Text numberOfLines={1} style={[styles.matchInterests, { color: theme.textMuted }]}>
            {interestLine}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  const renderCircleOrbitChip = (circle: DiscoverCircle, index: number, flatCanvas = false) => {
    const percent = circleHeatPercent(circle, index);
    const ringColor = ringColors[index % ringColors.length];
    const avatarUri = resolveCircleAvatarUrl({
      iconUrl: circle.iconUrl,
      bannerUrl: circle.bannerUrl,
      title: circle.title,
      slug: circle.slug,
    });
    return (
        <Pressable
        key={circle.circleId}
        onPress={() => openCircleProfile(circle)}
        style={({ pressed }) => [
          styles.matchChip,
          isTab && !flatCanvas && styles.matchChipTab,
          isTab && flatCanvas && styles.matchChipCanvas,
          {
            borderColor: flatCanvas ? theme.inputBorder : 'rgba(124,58,237,0.22)',
            backgroundColor: flatCanvas
              ? theme.mode === 'dark'
                ? theme.surface2
                : theme.inputBg
              : theme.mode === 'dark'
                ? theme.surface
                : '#ffffff',
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={[styles.matchPctBadge, { backgroundColor: ringColor }]}>
          <Text style={styles.matchPctBadgeText}>{percent}%</Text>
          </View>
        <View style={[styles.matchAvatarRing, avatarRingStyle(ringColor)]}>
          <Image source={{ uri: avatarUri }} style={styles.matchAvatar} />
        </View>
        <Text numberOfLines={1} style={[styles.matchName, { color: theme.text }]}>
          {circle.title}
        </Text>
        <Text numberOfLines={1} style={[styles.matchInterests, { color: theme.textMuted }]}>
          {t('explore.circles.memberCount').replace('{count}', String(circle.memberCount))}
        </Text>
      </Pressable>
    );
  };

  const renderFiltersButton = (iconSize = 18) => (
          <Pressable
      disabled={!userId}
      onPress={() => userId && setFiltersOpen((o) => !o)}
      style={({ pressed }) => [
        styles.topIconBtn,
        {
          borderColor: userFilters.filtersActive ? theme.accent : theme.inputBorder,
          backgroundColor: userFilters.filtersActive ? theme.accentSoft : theme.inputBg,
          opacity: !userId ? 0.42 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <SlidersHorizontal
        size={iconSize}
        color={userFilters.filtersActive ? theme.accent : theme.icon}
        strokeWidth={2.2}
      />
          </Pressable>
  );

  const renderSegmentSwitcher = (opts?: { inline?: boolean }) => (
    <ExploreSegmentSwitcher
      segment={segment}
      onSegmentChange={setSegment}
      inline={Boolean(opts?.inline && isTab)}
    />
  );

  const scrollYRef = useRef(0);

  /** Reset scroll when switching segment; public circles keeps search pinned open (see tabSearchPinnedOpen). */
  useEffect(() => {
    if (!isTab) return;
    scrollYRef.current = 0;
    exploreScrollY.value = 0;
    setScrollY(0);
    setSearchRevealPinned(false);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [segment, isTab, exploreScrollY]);

  const onExploreScrollJs = useCallback(
    (y: number) => {
      const prev = scrollYRef.current;
      scrollYRef.current = y;
      const crossedFab =
        (y >= EXPLORE_SEARCH_REVEAL_DISTANCE) !== (prev >= EXPLORE_SEARCH_REVEAL_DISTANCE);
      const crossedTop = (y > EXPLORE_SCROLL_TOP_Y) !== (prev > EXPLORE_SCROLL_TOP_Y);
      const crossedSearch =
        (y < EXPLORE_SEARCH_REVEAL_DISTANCE - 2) !== (prev < EXPLORE_SEARCH_REVEAL_DISTANCE - 2);
      if (crossedFab || crossedTop || crossedSearch) {
        setScrollY(y);
      }
      if (y >= EXPLORE_SEARCH_REVEAL_DISTANCE && searchRevealPinned) {
        setSearchRevealPinned(false);
      }
    },
    [searchRevealPinned]
  );

  const onExploreScroll = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number } } }) => {
      const y = e.nativeEvent.contentOffset.y;
      if (!mobileWebCompositorSafe()) {
        exploreScrollY.value = y;
      }
      onExploreScrollJs(y);
    },
    [exploreScrollY, onExploreScrollJs]
  );

  const openFloatingSearch = useCallback(() => {
    setSearchRevealPinned(true);
    exploreScrollY.value = 0;
    setScrollY(0);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, [exploreScrollY]);

  const scrollExploreToTop = useCallback(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  const scrollToCirclesEveryone = useCallback(() => {
    const anchor = circlesEveryoneRef.current;
    const scroll = scrollRef.current;
    if (!anchor || !scroll) return;
    anchor.measureInWindow((_ax, anchorY, _aw, _ah) => {
      scroll.measureInWindow((_sx, scrollWindowY, _sw, _sh) => {
        const nextY = Math.max(0, scrollYRef.current + anchorY - scrollWindowY - 12);
        scroll.scrollTo({ y: nextY, animated: true });
      });
    });
  }, []);

  const renderSearchField = (opts?: { refocus?: boolean; interestCycle?: boolean }) => {
    const cycleInterests = Boolean(
      opts?.interestCycle && isTab && segment === 'people' && query.length === 0
    );
    const showLiveSuggestions = isTab && query.trim().length > 0;
    return (
      <View style={styles.searchFieldStack}>
        <View
          style={[
            styles.searchField,
            isTab && styles.searchFieldTab,
            opts?.refocus && styles.searchFieldFloat,
            !opts?.refocus && {
              borderColor: theme.inputBorder,
              backgroundColor:
                isMobileWeb() || gpuSafe ? theme.inputBg : theme.mode === 'dark' ? 'rgba(15,23,42,0.72)' : theme.inputBg,
            },
            opts?.refocus && {
              borderColor: theme.inputBorder,
              backgroundColor: 'transparent',
            },
          ]}
        >
          <Search size={16} color={theme.textMuted} strokeWidth={2.3} />
          <View style={styles.searchInputWrap}>
            <TextInput
              ref={isTab ? searchInputRef : undefined}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => void (segment === 'people' ? loadUsers(query) : loadCircles(query))}
              placeholder={cycleInterests ? ' ' : searchPlaceholder}
              placeholderTextColor={theme.placeholder}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              style={[styles.searchInput, styles.searchInputWeb, { color: theme.text }]}
            />
            {cycleInterests ? (
              <ExploreSearchInterestHint interests={searchInterestHints} visible color={theme.textMuted} />
            ) : null}
          </View>
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
            >
              <X size={16} color={theme.textMuted} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        {showLiveSuggestions ? (
          <ExploreSearchLiveSuggestions
            query={query}
            segment={segment}
            circles={circlesCatalog.length > 0 ? circlesCatalog : circles}
            users={users}
            visible
            onPick={setQuery}
            textColor={theme.text}
            mutedColor={theme.textMuted}
            accentColor={theme.accent}
            borderColor={theme.inputBorder}
            surfaceColor={theme.surface}
          />
        ) : null}
      </View>
    );
  };

  const renderSearchCluster = (mode: 'scroll' | 'float' = 'scroll') => {
    if (mode === 'float') {
      const searchGlassBg =
        theme.mode === 'dark' ? 'rgba(8, 8, 10, 0.94)' : 'rgba(255, 255, 255, 0.96)';
      const SearchChrome = nativeAndroidGpuSafe() ? View : BlurChrome;
      return (
        <View style={styles.searchFloatRow}>
          <SearchChrome
            {...(nativeAndroidGpuSafe()
              ? {}
              : {
                  intensity: theme.mode === 'dark' ? 80 : 56,
                  tint: theme.mode === 'dark' ? 'dark' : 'light',
                })}
            style={[
              styles.searchFloatGlass,
              {
                borderColor: theme.inputBorder,
                backgroundColor: nativeAndroidGpuSafe()
                  ? searchGlassBg
                  : isMobileWeb()
                    ? theme.inputBg
                    : theme.mode === 'dark'
                      ? 'rgba(18, 18, 20, 0.55)'
                      : 'rgba(255, 255, 255, 0.72)',
              },
            ]}
          >
            {renderSearchField({ refocus: true, interestCycle: true })}
          </SearchChrome>
          {segment === 'people' ? renderFiltersButton(17) : null}
        </View>
      );
    }

    return (
      <View style={[styles.searchCluster, isTab && styles.searchClusterTab]}>
        {renderSearchField()}
        {isTab && segment === 'people' ? renderFiltersButton(17) : null}
        {!isTab ? (
          <>
            {renderFiltersButton(17)}
        <Pressable
          style={({ pressed }) => [
            styles.topIconBtn,
            {
              borderColor: theme.inputBorder,
              backgroundColor: theme.inputBg,
              opacity: pressed ? 0.82 : 1,
            },
          ]}
        >
          <Bell size={17} color={theme.icon} strokeWidth={2.2} />
        </Pressable>
          </>
        ) : null}
      </View>
    );
  };

  const hasCirclesData = circles.length > 0 || circlesCatalog.length > 0;
  const showPeopleLoading = segment === 'people' && loading && users.length === 0;
  const showCirclesLoading = segment === 'circles' && circlesLoading && !hasCirclesData;

  const blockScreenCapture = (!isTab || isTabActive) && !profileCircle;

  return (
    <View
      style={[styles.root, { backgroundColor: pageCanvas }, isMobileWeb() && styles.rootMobileWeb]}
      {...(Platform.OS === 'web' && mobileWebCompositorSafe()
        ? ({ dataSet: { mobileSafeShell: 'true' } } as object)
        : {})}
    >
      <DiscoverScreenCaptureGuard active={blockScreenCapture} />
      {EXPLORE_BINARY_ISOLATION !== 2 && isTab ? (
        <View
          style={[
            styles.exploreStickyChrome,
            {
              paddingTop: exploreTabHeaderTopPad(insets.top, isTab),
              paddingHorizontal: headerPadH,
              backgroundColor: pageCanvas,
            },
            mobileWebCompositorSafe() && styles.exploreStickyChromeSolid,
          ]}
          pointerEvents="box-none"
        >
          <BrandedTopBar
            title={segment === 'circles' ? t('explore.segment.public') : t('explore.segment.personal')}
            end={renderSegmentSwitcher({ inline: true })}
          />
          {segment === 'circles' ? (
            <View style={[styles.searchStickySlot, styles.searchStickySlotAlways]}>
              {renderSearchCluster('scroll')}
            </View>
          ) : (
            <ExploreStickySearchReveal
              scrollY={exploreScrollY}
              collapseDistance={EXPLORE_SEARCH_REVEAL_DISTANCE}
              pinned={searchRevealPinned}
              interactionEnabled={showTabSearchBar}
              style={styles.searchStickySlot}
            >
              {renderSearchCluster('float')}
            </ExploreStickySearchReveal>
          )}
        </View>
      ) : EXPLORE_BINARY_ISOLATION !== 2 ? (
        <View
          style={[
            styles.topBar,
            {
              paddingTop: 10,
              backgroundColor: pageCanvas,
            },
          ]}
        >
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
          >
            <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
          <View style={styles.brandWrap}>
            <CircleLogo size={26} stroke={theme.accent} />
            <View style={{ gap: 1 }}>
              <Text style={[styles.brandTitle, { color: theme.text }]}>Explore</Text>
              <Text style={[styles.brandSub, { color: theme.textMuted }]}>Premium matching</Text>
            </View>
          </View>
          {onNewChat ? (
        <Pressable
              onPress={onNewChat}
              style={({ pressed }) => [styles.headerEndBtn, pressed && { opacity: 0.7 }]}
            >
              <Plus size={22} color={theme.accent} strokeWidth={2.4} />
        </Pressable>
          ) : (
            <View style={styles.spacer} />
          )}
      </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        style={[
          styles.scrollBody,
          { backgroundColor: pageCanvas },
          mobileWebScrollContain(),
          mobileWebCompositorSafe() && styles.scrollBodyMobileSafe,
        ]}
        contentContainerStyle={[styles.screenScrollContent, { paddingBottom: scrollBottomPad }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'on-drag' : 'none'}
        nestedScrollEnabled={!mobileWebDisableNestedHScroll()}
        removeClippedSubviews={feedScrollRemoveClippedSubviews()}
        showsVerticalScrollIndicator
        onScroll={isTab && isTabActive ? onExploreScroll : undefined}
        scrollEventThrottle={Platform.OS === 'android' ? 48 : 32}
        {...(Platform.OS === 'web'
          ? ({ dataSet: { exploreScrollFeed: 'true' } } as object)
          : {})}
      >
      {!isTab ? renderSearchCluster('scroll') : null}
      {!isTab ? renderSegmentSwitcher() : null}

      {!userId ? (
        <View style={[styles.filterDeck, { borderBottomColor: theme.border, backgroundColor: pageCanvas }]}>
          <View style={[styles.noSessionBanner, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
            <Text style={[styles.noSessionText, { color: theme.errorText }]}>{t('discoverUsers.noSession')}</Text>
          </View>
        </View>
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 2 && !isTab && userId ? (
        <View style={styles.exploreIntro}>
          <Text style={[styles.exploreIntroText, { color: theme.textMuted }]}>{t('discoverUsers.listHint')}</Text>
        </View>
      ) : null}
      {EXPLORE_BINARY_ISOLATION !== 2 && segment === 'people' && bestMatches.length > 0 ? (
        <ExploreBestMatchRail
          title={t('explore.people.bestMatchRail')}
          seeAllLabel={t('explore.people.seeAll')}
          onSeeAll={() => setAiMatchOpen(true)}
          items={bestMatches}
          itemKey={(u) => u.peerUserId}
          chipStep={isTab ? 118 : 106}
          cinematic={exploreRailCinematic}
          autoPlay={exploreRailAutoPlay}
          renderItem={(user, index) => renderPersonOrbitChip(user, index, true)}
        />
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 2 && segment === 'people' && userId ? (
        <ExploreCirclesActive24hSections
          members={activeMembersPick.members}
          activityWindow={activeMembersPick.window}
          paddingHorizontal={headerPadH}
          autoPlay={exploreRailAutoPlay && activeMembersPick.members.length >= 3}
          onPressMember={openPerson}
          onPrefetchMember={prefetchPerson}
          onMessageMember={(peerId) => void rowActions.openMessage(peerId)}
        />
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 2 && segment === 'circles' && bestCircles.length > 0 ? (
        <ExploreBestMatchRail
          title={t('explore.circles.bestMatchRail')}
          seeAllLabel={t('explore.people.seeAll')}
          onSeeAll={scrollToCirclesEveryone}
          items={bestCircles}
          itemKey={(c) => c.circleId}
          chipStep={isTab ? 118 : 106}
          cinematic={exploreRailCinematic}
          autoPlay={exploreRailAutoPlay}
          renderItem={(circle, index) => renderCircleOrbitChip(circle, index, true)}
        />
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 2 && segment === 'people' && activeCards.length > 0 ? (
        <View style={[styles.sectionBlock, { paddingHorizontal: headerPadH }]}>
          <View style={styles.sectionTitleRow}>
            <View style={styles.sectionTitleLeft}>
              <Sparkles size={15} color="#34d399" strokeWidth={2.3} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('explore.people.onTimeRail')}</Text>
            </View>
            <Pressable style={({ pressed }) => [pressed && { opacity: 0.75 }]}>
              <Text style={[styles.sectionLink, { color: theme.accent }]}>{t('explore.people.seeAll')}</Text>
            </Pressable>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.bestMatchRail}
            {...horizontalRailScrollProps()}
          >
            {activeCards.map((user, index) => renderPersonOrbitChip(user, index + 12))}
          </ScrollView>
        </View>
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 2 &&
      segment === 'circles' &&
      userId &&
      trendingCirclesPick.circles.length > 0 ? (
        <ExploreActiveCirclesFlashSection
          circles={trendingCirclesPick.circles}
          activityWindow={trendingCirclesPick.window}
          paddingHorizontal={headerPadH}
          autoPlay={exploreRailAutoPlay && trendingCirclesPick.circles.length >= 3}
          onPressCircle={openCircleProfile}
          onPrefetchCircle={prefetchCircle}
        />
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 1 && error ? (
        <View style={[styles.errorBox, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}>
          <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
                <Pressable
            onPress={() => void (segment === 'people' ? loadUsers(query) : loadCircles(query))}
                  style={({ pressed }) => [
              styles.errorRetryBtn,
              { backgroundColor: theme.accent, opacity: pressed ? 0.88 : 1 },
                  ]}
                >
            <Text style={styles.errorRetryText}>{t('rooms.error.retry')}</Text>
                </Pressable>
        </View>
      ) : null}

      {EXPLORE_BINARY_ISOLATION !== 1 ? (
      <View style={[styles.listContent, { paddingHorizontal: listPadH }]}>
        {showPeopleLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={[styles.loadingLabel, { color: theme.textMuted }]}>{t('discoverUsers.loading')}</Text>
        </View>
      ) : null}

        {showCirclesLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={[styles.loadingLabel, { color: theme.textMuted }]}>{t('explore.circles.loading')}</Text>
          </View>
        ) : null}

        {segment === 'people' && !loading && users.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>{t('discoverUsers.empty.noResults')}</Text>
          </View>
        ) : null}

        {segment === 'people' && !loading && users.length > 0 && filteredUsers.length === 0 ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>{t('discoverUsers.empty.filteredOut')}</Text>
          </View>
        ) : null}

        {segment === 'circles' && !showCirclesLoading && !hasCirclesData ? (
          <View style={[styles.emptyBox, { borderColor: theme.emptyBorder, backgroundColor: theme.emptyBg }]}>
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>{t('explore.circles.empty')}</Text>
          </View>
        ) : null}

        {segment === 'people' && !loading && browseUsers.length > 0 ? (
          <>
            <View
              style={[
                styles.sectionTitleRow,
                { paddingHorizontal: listPadH > 0 ? listPadH : headerPadH },
              ]}
            >
              <View style={[styles.sectionTitleLeft, styles.everyoneTitleLeft]}>
                <Users size={15} color={theme.accent} strokeWidth={2.3} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('explore.people.everyone')}
                </Text>
              </View>
              <ExploreEveryoneBrowseToolbar
                sort={everyoneBrowseSort}
                onSortChange={setEveryoneBrowseSort}
                layout={everyoneBrowseLayout}
                onLayoutChange={setEveryoneBrowseLayout}
              />
            </View>
            <DiscoverEveryoneBrowseBody
              users={sortedBrowseUsers}
              layout={everyoneBrowseLayout}
              bleed
              contentPadH={listPadH}
              edgeToEdge={peopleListEdgeToEdge || listPadH === 0}
              actions={everyoneBrowseActions}
            />
          </>
        ) : null}

        {segment === 'circles' && !circlesLoading && sortedBrowseCircles.length > 0 ? (
          <>
            <View
              ref={circlesEveryoneRef}
              collapsable={false}
              style={[
                styles.sectionTitleRow,
                { paddingHorizontal: listPadH > 0 ? listPadH : headerPadH },
              ]}
            >
              <View style={[styles.sectionTitleLeft, styles.everyoneTitleLeft]}>
                <Compass size={15} color={theme.accent} strokeWidth={2.3} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('explore.circles.everyone')}
                </Text>
              </View>
              <ExploreEveryoneBrowseToolbar
                sort={circlesBrowseSort}
                onSortChange={setCirclesBrowseSort}
                layout={circlesBrowseLayout}
                onLayoutChange={setCirclesBrowseLayout}
              />
            </View>
            <DiscoverEveryoneCircleBrowseBody
              circles={sortedBrowseCircles}
              layout={circlesBrowseLayout}
              bleed
              contentPadH={listPadH}
              edgeToEdge={peopleListEdgeToEdge || listPadH === 0}
              actions={everyoneCircleBrowseActions}
            />
          </>
        ) : null}

        {segment === 'people' && !isTab && !loading ? (
          <DiscoverPersonList bleed contentPadH={listPadH}>
            {filteredUsers.map((user, index) => (
              <DiscoverPersonCardSwipeable
                key={user.peerUserId}
                user={user}
                isFollowing={rowActions.isFollowing(user)}
                showLiveRing={Boolean(user.activeToday)}
                busy={rowActions.openingPeerId === user.peerUserId}
                isLast={index === filteredUsers.length - 1}
                onPress={() => void rowActions.openMessage(user.peerUserId)}
                onMessage={() => void rowActions.openMessage(user.peerUserId)}
              />
            ))}
          </DiscoverPersonList>
        ) : null}
      </View>
      ) : null}
      </ScrollView>

      {EXPLORE_BINARY_ISOLATION !== 1
        ? gpuSafe
          ? (
              <View
                pointerEvents={showFloatingSearchFab ? 'auto' : 'none'}
                style={[
                  styles.exploreFab,
                  styles.exploreFabSearch,
                  {
                    bottom: floatChromeBottom + 52,
                    backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
                    borderColor: theme.inputBorder,
                    opacity: showFloatingSearchFab ? 1 : 0,
                  },
                ]}
              >
                <Pressable
                  onPress={openFloatingSearch}
                  style={({ pressed }) => [styles.exploreFabPressable, pressed && { opacity: 0.88 }]}
                >
                  <Search size={20} color={theme.accent} strokeWidth={2.3} />
                </Pressable>
              </View>
            )
          : (
              <Animated.View
                pointerEvents={showFloatingSearchFab ? 'auto' : 'none'}
                style={[
                  styles.exploreFab,
                  styles.exploreFabSearch,
                  searchFabAnimStyle,
                  {
                    bottom: floatChromeBottom + 52,
                    backgroundColor: theme.mode === 'dark' ? 'rgba(30, 41, 59, 0.96)' : '#ffffff',
                    borderColor: theme.inputBorder,
                  },
                ]}
              >
                <Pressable
                  onPress={openFloatingSearch}
                  style={({ pressed }) => [styles.exploreFabPressable, pressed && { opacity: 0.88 }]}
                >
                  <Search size={20} color={theme.accent} strokeWidth={2.3} />
                </Pressable>
              </Animated.View>
            )
        : null}

      {EXPLORE_BINARY_ISOLATION !== 1
        ? gpuSafe
          ? (
              <View
                pointerEvents={showScrollTopFab ? 'auto' : 'none'}
                style={[
                  styles.exploreFab,
                  styles.exploreFabTop,
                  {
                    bottom: floatChromeBottom,
                    backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
                    borderColor: theme.inputBorder,
                    opacity: showScrollTopFab ? 1 : 0,
                  },
                ]}
              >
                <Pressable
                  onPress={scrollExploreToTop}
                  style={({ pressed }) => [styles.exploreFabPressable, pressed && { opacity: 0.88 }]}
                >
                  <ChevronUp size={20} color={theme.accent} strokeWidth={2.4} />
                </Pressable>
              </View>
            )
          : (
              <Animated.View
                pointerEvents={showScrollTopFab ? 'auto' : 'none'}
                style={[
                  styles.exploreFab,
                  styles.exploreFabTop,
                  scrollTopFabAnimStyle,
                  {
                    bottom: floatChromeBottom,
                    backgroundColor: theme.mode === 'dark' ? 'rgba(30, 41, 59, 0.96)' : '#ffffff',
                    borderColor: theme.inputBorder,
                  },
                ]}
              >
                <Pressable
                  onPress={scrollExploreToTop}
                  style={({ pressed }) => [styles.exploreFabPressable, pressed && { opacity: 0.88 }]}
                >
                  <ChevronUp size={20} color={theme.accent} strokeWidth={2.4} />
                </Pressable>
              </Animated.View>
            )
        : null}

      {EXPLORE_BINARY_ISOLATION !== 1 ? (
      <DiscoverUsersFilterSheet
        visible={Boolean(userId) && filtersOpen && segment === 'people'}
        onClose={() => setFiltersOpen(false)}
        sortBy={userFilters.sortBy}
        setSortBy={userFilters.setSortBy}
        requireCircleId={userFilters.requireCircleId}
        setRequireCircleId={userFilters.setRequireCircleId}
        requireAvatar={userFilters.requireAvatar}
        setRequireAvatar={userFilters.setRequireAvatar}
        filterCountry={userFilters.filterCountry}
        setFilterCountry={userFilters.setFilterCountry}
        filterGender={userFilters.filterGender}
        setFilterGender={userFilters.setFilterGender}
        filterLanguage={userFilters.filterLanguage}
        setFilterLanguage={userFilters.setFilterLanguage}
        filterTenure={userFilters.filterTenure}
        setFilterTenure={userFilters.setFilterTenure}
        filterActiveToday={userFilters.filterActiveToday}
        setFilterActiveToday={userFilters.setFilterActiveToday}
        onTimeOnly={userFilters.onTimeOnly}
        setOnTimeOnly={userFilters.setOnTimeOnly}
        activeNowOnly={userFilters.activeNowOnly}
        setActiveNowOnly={userFilters.setActiveNowOnly}
        circlingOnly={userFilters.circlingOnly}
        setCirclingOnly={userFilters.setCirclingOnly}
        selfInterestTokens={userFilters.selfInterestTokens}
        aiStrongMatchCount={
          userFilters.aiInterestMatch ? userFilters.countAiStrongMatches(filteredUsers) : 0
        }
        selectedCountryLabel={userFilters.selectedCountryLabel}
        selfGender={userFilters.selfGender}
        selfPreferredLang={userFilters.selfPreferredLang}
        filtersActive={userFilters.filtersActive}
        applySelfDemographics={userFilters.applySelfDemographics}
        clearFilters={userFilters.clearFilters}
        countryChips={userFilters.countryChips}
        genderChips={userFilters.genderChips}
        tenureChips={userFilters.tenureChips}
        sortOptions={userFilters.sortOptions}
        aiInterestMatch={userFilters.aiInterestMatch}
        setAiInterestMatch={userFilters.setAiInterestMatch}
        canUseAiInterestMatch={userFilters.canUseAiInterestMatch}
      />
      ) : null}
      <Modal
        visible={aiMatchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAiMatchOpen(false)}
      >
        <View style={styles.aiModalRoot}>
          <Pressable style={styles.aiModalBackdrop} onPress={() => setAiMatchOpen(false)} />
          <View
            style={[
              styles.aiModalCard,
              { borderColor: 'rgba(148,163,184,0.3)', backgroundColor: theme.mode === 'dark' ? theme.surface : '#f8fafc' },
            ]}
          >
            <Pressable onPress={() => setAiMatchOpen(false)} style={styles.aiClose}>
              <X size={18} color="#cbd5e1" strokeWidth={2.2} />
            </Pressable>
            <Text style={styles.aiKicker}>AI Match</Text>
            <Text style={[styles.aiTitle, { color: theme.text }]}>Your best emotional fit tonight</Text>
            <GestureHandlerRootView style={styles.aiOrbitGestureRoot}>
              <ExploreAiMatchOrbit
                candidates={orbitCandidates}
                active={aiMatchOpen}
                hintPlacement="below"
                matchPercent={matchPercentFor}
                ringColors={ringColors}
                centerAvatarUrl={viewerAvatarUrl}
                centerLabel={viewerFirstName}
                onDisplayNodesChange={setOrbitDisplayNodes}
                onPressNode={(peerUserId) => {
                  openPerson(peerUserId);
                  setAiMatchOpen(false);
                }}
                onPressInNode={prefetchPerson}
              />
            </GestureHandlerRootView>
            <Pressable
              onPress={() => {
                if (orbitDisplayNodes[0]) void rowActions.openMessage(orbitDisplayNodes[0].peerUserId);
                setAiMatchOpen(false);
              }}
              style={({ pressed }) => [styles.aiCta, { backgroundColor: theme.accent, opacity: pressed ? 0.9 : 1 }]}
            >
              <Sparkles size={16} color={theme.accentFg} strokeWidth={2.4} />
              <Text style={[styles.aiCtaText, { color: theme.accentFg }]}>Start AI matched chat</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {isTab && !onOpenUserProfile ? (
        <UserProfileModal
          visible={Boolean(profileUserId)}
          sessionUserId={userId}
          targetUserId={profileUserId}
          initialProfile={profilePreview}
          darkMode={theme.mode === 'dark'}
          onClose={() => {
            setProfileUserId(null);
            setProfilePreview(null);
          }}
          onOpenDirectMessage={(peerUserId) => {
            setProfileUserId(null);
            setProfilePreview(null);
            void rowActions.openMessage(peerUserId);
          }}
        />
      ) : null}

      {isTab ? (
        <>
          <PublicCircleScreenCaptureAllow active={Boolean(profileCircle)} />
          <CircleProfileModal
          visible={Boolean(profileCircle)}
          circleSlug={
            profileCircle ? profileCircle.slug || profileCircle.circleId : null
          }
          initialPreview={
            profileCircle ? circleInfoPreviewFromDiscover(profileCircle) : null
          }
          onClose={() => setProfileCircle(null)}
          onOpenCircle={(id) => {
            setProfileCircle(null);
            onOpenCircle?.(id);
          }}
        />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  rootMobileWeb: {
    maxWidth: '100%',
  },
  scrollBody: { flex: 1 },
  screenScrollContent: {
    flexGrow: 1,
    paddingBottom: 36,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 0,
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 4,
  },
  exploreStickyChrome: {
    zIndex: 28,
    width: '100%',
    alignSelf: 'stretch',
    paddingBottom: 4,
    ...Platform.select({
      web: { position: 'sticky', top: 0 } as object,
      default: {},
    }),
  },
  exploreStickyChromeSolid: {
    ...Platform.select({
      web: {
        isolation: 'isolate',
        contain: 'layout style',
      } as object,
      default: {},
    }),
  },
  scrollBodyMobileSafe: {
    overflow: 'hidden',
    maxWidth: '100%',
    ...Platform.select({
      web: { contain: 'strict', overflowX: 'hidden' } as object,
      default: {},
    }),
  },
  searchStickySlot: {
    width: '100%',
    alignSelf: 'stretch',
    paddingBottom: 2,
  },
  searchStickySlotAlways: {
    marginTop: 8,
    paddingHorizontal: 0,
    minHeight: 52,
    zIndex: 1,
  },
  searchFloatRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchFloatGlass: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        ...webBackdropBlurCss(16),
        ...webOnlyBoxShadow('0 8px 28px rgba(10, 10, 12, 0.22)'),
      } as object,
      ios: {
        shadowColor: '#0a0a0c',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.14,
        shadowRadius: 14,
      },
      default: { elevation: 6 },
    }),
  },
  searchFieldFloat: {
    borderWidth: 0,
    minHeight: 44,
  },
  brandWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandWrapTab: { flex: 1, gap: 12 },
  brandTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandSub: { fontSize: 11, fontWeight: '600' },
  iconBtn: { padding: 10, borderRadius: 8 },
  headerEndBtn: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  spacer: { width: 42 },
  filterDeck: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchCluster: {
    paddingHorizontal: 14,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchClusterTab: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  searchFieldTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
  },
  segmentWrap: {
    marginTop: 12,
    marginHorizontal: 14,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  segmentWrapTab: {
    padding: 5,
    borderRadius: 999,
  },
  segmentInlineShell: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    gap: 3,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  segmentInlineShellFill: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
  segmentInlineBtn: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  segmentInlineBtnActive: Platform.select({
    web: {
      backgroundImage: `linear-gradient(120deg, ${EXPLORE_GRADIENT[0]} 0%, ${EXPLORE_GRADIENT[1]} 52%, ${EXPLORE_GRADIENT[2]} 100%)`,
    } as object,
    default: { backgroundColor: '#4f46e5' },
  }),
  segmentInlineText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: -0.08,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  segmentBtnActiveTab: Platform.select({
    web: {
      backgroundImage: `linear-gradient(120deg, ${EXPLORE_GRADIENT[0]} 0%, ${EXPLORE_GRADIENT[1]} 52%, ${EXPLORE_GRADIENT[2]} 100%)`,
    } as object,
    default: { backgroundColor: '#4f46e5' },
  }),
  segmentText: { fontSize: 13, fontWeight: '800' },
  exploreFab: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    zIndex: 70,
    ...Platform.select({
      web: webOnlyBoxShadow('0 8px 24px rgba(10, 10, 12, 0.22)') as object,
      ios: {
        shadowColor: '#0a0a0c',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
      },
      default: { elevation: 8 },
    }),
  },
  exploreFabSearch: {},
  exploreFabTop: {},
  exploreFabPressable: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitleLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  everyoneTitleLeft: { flexShrink: 1, minWidth: 0 },
  activeNowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22c55e',
  },
  exploreIntro: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 2,
  },
  exploreIntroText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    letterSpacing: -0.06,
  },
  filterGroup: {
    gap: 7,
  },
  filterGroupTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.72,
    textTransform: 'uppercase',
    opacity: 0.88,
  },
  filterChipScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  stripChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  stripChipCompact: {
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  stripChipText: {
    fontSize: 13,
    fontWeight: '700',
    maxWidth: 140,
  },
  stripChipTextCompact: {
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 120,
  },
  filterFootnoteBox: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  filterFootnoteBoxSheet: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 2,
  },
  stripFootnote: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
  stripFootnoteSheet: {
    fontSize: 11,
    lineHeight: 15.5,
  },
  sheetSectionRule: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 12,
  },
  filterModalRoot: { flex: 1 },
  filterModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.52)',
  },
  filterModalChrome: {
    ...StyleSheet.absoluteFillObject,
  },
  filterModalChromeNative: {
    justifyContent: 'flex-end',
  },
  filterModalChromeWeb: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  filterSheetCard: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterSheetCardWeb: {
    maxWidth: 400,
  },
  sheetGrabTouch: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
  },
  sheetGrabBar: {
    width: 38,
    height: 4,
    borderRadius: 2,
    opacity: 0.9,
  },
  sheetGrabWebSpacer: { height: 6 },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    gap: 12,
  },
  sheetTitleText: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
    flex: 1,
  },
  sheetDoneBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 48,
  },
  sheetDoneLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  sheetSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 12,
  },
  filterSheetScroll: {},
  filterSheetScrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 6,
    flexGrow: 1,
  },
  filterSheetBody: {
    gap: 13,
    paddingBottom: 10,
  },
  filterChipSheet: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  filterChipTextSheet: {
    fontSize: 12,
    fontWeight: '600',
  },
  noSessionBanner: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  noSessionText: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  searchFieldStack: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
  },
  searchField: {
    flex: 1,
    minWidth: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    minHeight: 44,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDivider: {
    alignSelf: 'stretch',
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
  },
  filtersSectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.55,
    textTransform: 'uppercase',
    marginTop: 4,
    opacity: 0.92,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearFiltersBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingHorizontal: 2,
    marginTop: 4,
  },
  clearFiltersText: {
    fontSize: 14,
    fontWeight: '700',
  },
  /** `minWidth: 0` so flex layout does not clip the placeholder on web / small headers. */
  searchInputWrap: { flex: 1, minWidth: 0, position: 'relative', justifyContent: 'center' },
  searchInput: { flex: 1, flexGrow: 1, minWidth: 0, fontSize: 15, fontWeight: '400', paddingVertical: 0 },
  searchInputWeb: Platform.select({
    web: { outlineStyle: 'none', outlineWidth: 0, minWidth: 0 } as const,
    default: {},
  }),
  errorBox: {
    marginTop: 10,
    marginHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    padding: 10,
  },
  errorText: { fontSize: 13, fontWeight: '600' },
  errorRetryBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  errorRetryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  listContent: {
    paddingTop: 10,
    paddingBottom: 32,
  },
  sectionBlock: { marginTop: 6, marginBottom: 8 },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.28 },
  sectionLink: { fontSize: 13, fontWeight: '700' },
  bestMatchRail: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingRight: 16 },
  activeNowRail: { flexDirection: 'row', alignItems: 'stretch', gap: 12, paddingRight: 16 },
  browseSectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.28,
    marginBottom: 10,
    marginTop: 4,
  },
  matchChip: {
    width: 94,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    gap: 3,
  },
  matchChipTab: {
    width: 108,
    paddingTop: 14,
    borderRadius: 20,
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: '#6366f1',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 14,
      },
      android: { elevation: 3 },
      web: webOnlyBoxShadow('0 8px 24px rgba(99, 102, 241, 0.12)') as object,
      default: {},
    }),
  },
  /** Best-match rail: flush on main canvas — no lifted card shadow. */
  matchChipCanvas: {
    width: 108,
    paddingTop: 12,
    borderRadius: 16,
    position: 'relative',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: { shadowOpacity: 0, shadowRadius: 0 },
      android: { elevation: 0 },
      default: { boxShadow: 'none' } as object,
    }),
  },
  matchPctBadge: {
    position: 'absolute',
    top: 4,
    zIndex: 2,
    minWidth: 36,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    alignItems: 'center',
  },
  matchPctBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  matchInterests: { fontSize: 11, fontWeight: '500', width: '100%', textAlign: 'center' },
  matchChipTabPosition: { position: 'relative' },
  matchAvatarRing: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    padding: 2,
    position: 'relative',
    ...Platform.select({
      ios: { shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.45, shadowRadius: 8 },
      android: { elevation: 4 },
      default: {},
    }),
  },
  matchAvatar: { width: '100%', height: '100%', borderRadius: 27 },
  matchAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  matchAvatarFallbackText: { color: '#67e8f9', fontWeight: '800', fontSize: 18 },
  liveDot: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 10,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#22c55e',
  },
  matchName: { fontSize: 12, fontWeight: '700', width: '100%', textAlign: 'center' },
  matchPct: { fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
  activeNowCol: { gap: 10 },
  activeCardWide: {
    width: 300,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#0a0a0c',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
      web: webOnlyBoxShadow('0 4px 18px rgba(10, 10, 12, 0.06)') as object,
      default: {},
    }),
  },
  activeCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  activeCardTab: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0a0a0c',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
      web: webOnlyBoxShadow('0 4px 18px rgba(10, 10, 12, 0.06)') as object,
      default: {},
    }),
  },
  activeLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 11 },
  activeAvatar: { width: 46, height: 46, borderRadius: 23 },
  activeAvatarOnline: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#22c55e',
    borderWidth: 2,
    borderColor: '#fff',
  },
  activeName: { fontSize: 15, fontWeight: '700', letterSpacing: -0.15 },
  activeMeta: { marginTop: 4, fontSize: 12, fontWeight: '500' },
  activeInterestRow: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  activeTags: { marginTop: 3, flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateTag: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  stateTagText: { fontSize: 10, fontWeight: '700', color: '#86efac' },
  circlingTag: { backgroundColor: 'rgba(34,197,94,0.16)' },
  circlingTagText: { fontSize: 10, fontWeight: '700', color: '#16a34a' },
  messageIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageCta: {
    borderRadius: 999,
    minHeight: 34,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageCtaText: { fontSize: 12, fontWeight: '800' },
  loadingWrap: {
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingLabel: { fontSize: 13, fontWeight: '600' },
  emptyBox: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  emptyText: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  rowWrap: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  rowWrapLast: {
    borderBottomWidth: 0,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 13 },
  nameCol: { flex: 1, minWidth: 0, paddingTop: 1 },
  cardExtras: { marginTop: 11, gap: 7, alignSelf: 'stretch' },
  avatarRing: {
    borderWidth: 1,
    padding: 2,
    borderRadius: 28,
    backgroundColor: 'transparent',
  },
  avatarWrapInner: {
    width: 48,
    height: 48,
    position: 'relative',
    borderRadius: 24,
    overflow: 'hidden',
  },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  onlineDot: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  avatarText: { fontSize: 16, fontWeight: '600' },
  rowTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.28,
    lineHeight: 22,
  },
  circleIdLine: {
    marginTop: 3,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.45,
    opacity: 0.48,
  },
  metaRow: { marginTop: 5, flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaInline: { flex: 1, fontSize: 12.5, fontWeight: '400', lineHeight: 16 },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagPill: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  tagText: { fontSize: 11, fontWeight: '500' },
  tagTextEmph: { letterSpacing: 0.15 },
  sameLangHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'stretch',
    paddingTop: 1,
  },
  fttRibbonIcon: { marginTop: 0 },
  sameLangHintText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  bioText: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
  messageBtnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
    marginTop: 0,
  },
  messageBtnCompactText: { fontSize: 12.5, fontWeight: '700' },
  filterExplain: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 17,
    marginTop: 2,
  },
  fieldStack: {
    alignSelf: 'stretch',
    gap: 6,
    marginTop: 4,
  },
  fieldStackSpaced: {
    marginTop: 14,
  },
  fieldLabelAbove: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  langInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'stretch',
    minWidth: 0,
  },
  demoFilterInput: {
    alignSelf: 'stretch',
    minHeight: 44,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '500',
    borderWidth: StyleSheet.hairlineWidth,
  },
  langCodeInput: {
    flex: 1,
    minWidth: 0,
  },
  fillFromProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  fillFromProfileText: { fontSize: 12, fontWeight: '700' },
  quickSelfRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    marginTop: 4,
  },
  quickSelfText: { fontSize: 13, fontWeight: '700' },
  aiModalRoot: { flex: 1, justifyContent: 'center', paddingHorizontal: 16 },
  aiModalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2,6,23,0.88)' },
  aiModalCard: {
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
    overflow: 'hidden',
    ...Platform.select({
      web: webOnlyBoxShadow('0 0 48px rgba(56,189,248,0.15), 0 0 96px rgba(99,102,241,0.1)') as object,
      default: {},
    }),
  },
  aiClose: { alignSelf: 'flex-end', padding: 4 },
  aiKicker: { color: '#67e8f9', fontWeight: '800', fontSize: 12, letterSpacing: 0.36 },
  aiTitle: { marginTop: 4, fontSize: 20, fontWeight: '800', letterSpacing: -0.35 },
  aiOrbitGestureRoot: { marginTop: 12, width: '100%', alignItems: 'center' },
  aiCta: {
    marginTop: 10,
    minHeight: 46,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  aiCtaText: { fontSize: 14, fontWeight: '800' },
});
