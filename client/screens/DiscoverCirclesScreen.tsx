import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import {
  Briefcase,
  Home,
  LayoutGrid,
  Shirt,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import CircleMartDepartmentsModal from '../components/circleMart/CircleMartDepartmentsModal';
import { circleInfoPreviewFromDiscover, prefetchCircleContext } from '../lib/circleInfoPreview';
import MartProductTile from '../components/circleMart/MartProductTile';
import { DiscoverPersonList } from '../components/explore/DiscoverPersonCard';
import DiscoverPersonCardSwipeable from '../components/explore/DiscoverPersonCardSwipeable';
import DiscoverUserActiveStrip from '../components/explore/DiscoverUserActiveStrip';
import DiscoverUsersFilterSheet from '../components/explore/DiscoverUsersFilterSheet';
import { SegmentTabs } from '../components/SegmentTabs';
import { SearchHeader } from '../components/SearchHeader';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { UserProfileModal } from '../components/UserProfileModal';
import { CircleLiveProvider, useCircleLiveSyncDiscoverIds } from '../contexts/CircleLiveContext';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { shellScrollPaddingBottom } from '../lib/shellLayout';
import { useDiscoverUsersFilters } from '../hooks/useDiscoverUsersFilters';
import { useDiscoverUserRowActions } from '../hooks/useDiscoverUserRowActions';
import { type MartDeptId } from '../lib/circleMartCatalog';
import {
  discoverPublicPrivateCirclesApi,
  joinPublicPrivateCircleApi,
  privateCircleRouteId,
} from '../lib/community/privateCirclesApi';
import type { PrivateCircleSummary } from '../lib/community/types';
import {
  discoverCirclesApi,
  discoverUsersForDmApi,
  joinCircleApi,
  type DiscoverCircle,
  type DiscoverableDmUser,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import {
  discoverUserToPublicProfilePreview,
  prefetchUserPublicProfile,
} from '../lib/discoverProfilePreview';
import { pickDiscoverBestMatchUsers } from '../lib/discoverBestMatch';
import { isUserOnTime } from '../lib/exploreOnTime';

type Props = {
  webPathname?: string;
  initialExploreMode?: ExploreMode;
  onExploreModeChange?: (mode: ExploreMode) => void;
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string, preview?: import('../lib/circleInfoPreview').CircleInfoPreview) => void;
  onOpenCreatorStudio?: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
};

type ExploreMode = 'circles' | 'people';
const BEST_MATCH_RAIL_MAX = 12;

const FETCH_LIMIT = 50;
const DEBOUNCE_MS = 360;

const DEPT_ORDER: MartDeptId[] = ['all', 'flash', 'gadgets', 'fashion', 'home', 'spaces'];

const DEPT_LUCIDE: Record<MartDeptId, LucideIcon> = {
  all: LayoutGrid,
  flash: Zap,
  gadgets: Smartphone,
  fashion: Shirt,
  home: Home,
  spaces: Users,
};

const GRID_GAP = 12;

function categoryIconWell(id: MartDeptId, isDark: boolean): { bg: string; border: string } {
  if (isDark) {
    return { bg: 'rgba(255,255,255,0.06)', border: 'rgba(255,255,255,0.12)' };
  }
  switch (id) {
    case 'all':
      return { bg: '#f1f5f9', border: 'rgba(148,163,184,0.35)' };
    case 'flash':
      return { bg: 'rgba(248, 86, 6, 0.12)', border: 'rgba(248, 86, 6, 0.32)' };
    case 'gadgets':
      return { bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(14, 165, 233, 0.32)' };
    case 'fashion':
      return { bg: 'rgba(244, 63, 94, 0.1)', border: 'rgba(244, 63, 94, 0.28)' };
    case 'home':
      return { bg: 'rgba(16, 185, 129, 0.11)', border: 'rgba(16, 185, 129, 0.3)' };
    case 'spaces':
      return { bg: 'rgba(139, 92, 246, 0.12)', border: 'rgba(139, 92, 246, 0.32)' };
  }
}

type SectionHeadingProps = {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  textColor: string;
  accentColor: string;
  accentFg: string;
  segmentTrackBg: string;
  showSegmentedControl?: boolean;
  segmentedControlOptions?: string[];
  onSegmentedControlChange?: (selectedIndex: number) => void;
  selectedSegmentedControlIndex?: number;
};

function MartExploreSectionHeading({
  title,
  actionLabel,
  onAction,
  textColor,
  accentColor,
  accentFg,
  segmentTrackBg,
  showSegmentedControl,
  segmentedControlOptions,
  onSegmentedControlChange,
  selectedSegmentedControlIndex,
}: SectionHeadingProps) {
  return (
    <View style={styles.sectionHeadRow}>
      <Text style={[styles.sectionHeadTitle, { color: textColor }]}>{title}</Text>
      {segmentedControlOptions && (
        <View style={[styles.segmentedControl, { backgroundColor: segmentTrackBg }]}>
          {segmentedControlOptions.map((option, index) => (
            <Pressable
              key={index}
              onPress={() => onSegmentedControlChange?.(index)}
              style={[
                styles.segmentedControlItem,
                selectedSegmentedControlIndex === index && { backgroundColor: accentColor }
              ]}
              accessibilityRole="button"
              accessibilityLabel={option}
            >
              <Text style={[
                styles.segmentedControlItemText,
                { color: selectedSegmentedControlIndex === index ? accentFg : textColor }
              ]}>
                {option}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [styles.sectionHeadAction, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={[styles.sectionHeadActionText, { color: accentColor }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function circleMatchesDept(circle: DiscoverCircle, dept: MartDeptId): boolean {
  if (dept === 'all' || dept === 'spaces') return true;
  const hay = `${circle.title} ${circle.rulesText || ''}`.toLowerCase();
  if (dept === 'flash') {
    return /(trend|trending|hot|live|active|daily|today|popular|news)/.test(hay);
  }
  if (dept === 'gadgets') {
    return /(tech|ai|code|coding|dev|developer|gadget|crypto|web3|startup)/.test(hay);
  }
  if (dept === 'fashion') {
    return /(fashion|style|beauty|design|creative|art|dance|music|lifestyle)/.test(hay);
  }
  if (dept === 'home') {
    return /(home|local|family|friends|community|city|school|study|neighborhood)/.test(hay);
  }
  return true;
}

function privateCommunityMatchesDept(community: PrivateCircleSummary, dept: MartDeptId): boolean {
  if (dept === 'all' || dept === 'spaces') return true;
  const hay = `${community.title} ${community.description || ''} ${community.category || ''}`.toLowerCase();
  if (dept === 'flash') {
    return /(trend|trending|hot|live|active|daily|today|popular|news)/.test(hay);
  }
  if (dept === 'gadgets') {
    return /(tech|ai|code|coding|dev|developer|gadget|crypto|web3|startup)/.test(hay);
  }
  if (dept === 'fashion') {
    return /(fashion|style|beauty|design|creative|art|dance|music|lifestyle)/.test(hay);
  }
  if (dept === 'home') {
    return /(home|local|family|friends|community|city|school|study|neighborhood)/.test(hay);
  }
  return true;
}

function DiscoverSkeletonCard({
  borderColor,
  cardBg,
  coverBg,
  lineBg,
  lineMutedBg,
  btnBg,
}: {
  borderColor: string;
  cardBg: string;
  coverBg: string;
  lineBg: string;
  lineMutedBg: string;
  btnBg: string;
}) {
  return (
    <View style={[styles.skeletonCard, { borderColor, backgroundColor: cardBg }]}>
      <View style={[styles.skeletonCover, { backgroundColor: coverBg }]} />
      <View style={styles.skeletonContent}>
        <View>
          <View style={[styles.skeletonTitle, { backgroundColor: lineBg }]} />
          <View style={[styles.skeletonSub, { backgroundColor: lineMutedBg }]} />
        </View>
        <View style={styles.skeletonBottom}>
          <View style={[styles.skeletonMeta, { backgroundColor: lineMutedBg }]} />
          <View style={[styles.skeletonBtn, { backgroundColor: btnBg }]} />
        </View>
      </View>
    </View>
  );
}

function DiscoverCirclesScreenInner({
  initialExploreMode = 'circles',
  onExploreModeChange,
  onOpenCircle,
  onOpenCircleInfo,
  onOpenCreatorStudio,
  onOpenUserProfile,
  onOpenDirectMessage,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const listMaxWidth = Math.min(960, width);

  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoverCircle[]>([]);
  const [publicCommunities, setPublicCommunities] = useState<PrivateCircleSummary[]>([]);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [bootLoading, setBootLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [dept, setDept] = useState<MartDeptId>('all');
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [exploreMode, setExploreMode] = useState<ExploreMode>(initialExploreMode);
  const onExploreMode = useCallback(
    (mode: ExploreMode) => {
      setExploreMode(mode);
      onExploreModeChange?.(mode);
    },
    [onExploreModeChange]
  );
  const exploreTitle = t('nav.explore');
  const [usersLoading, setUsersLoading] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [profilePreview, setProfilePreview] = useState<PublicUserProfile | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const userFilters = useDiscoverUsersFilters(userId);
  const rowActions = useDiscoverUserRowActions({
    userId,
    onOpenedDm: (peerUserId) => {
      if (onOpenDirectMessage) {
        onOpenDirectMessage(peerUserId);
        return;
      }
      onOpenCircle(`dm:${peerUserId}`);
    },
    onUsersPatch: setUsers,
  });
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
    try {
      const [rows, discoveredPublic] = await Promise.all([
        discoverCirclesApi(s.userId, {
          limit: FETCH_LIMIT,
          search: debouncedSearch || undefined,
        }),
        discoverPublicPrivateCirclesApi(s.userId, {
          limit: FETCH_LIMIT,
          search: debouncedSearch || undefined,
        }),
      ]);
      setItems(rows);
      setPublicCommunities(discoveredPublic);
    } catch (e) {
      if (__DEV__) console.warn('[DiscoverCirclesScreen.load]', e);
      setItems([]);
      setPublicCommunities([]);
    }
    return s.userId;
  }, [debouncedSearch]);

  const loadUsers = useCallback(async () => {
    if (!userId) return;
    setUsersLoading(true);
    try {
      const q = userFilters.apiQuery;
      const userRows = await discoverUsersForDmApi(userId, {
        limit: FETCH_LIMIT,
        search: debouncedSearch || undefined,
        country: q.country || undefined,
        gender: q.gender || undefined,
        language: q.language || undefined,
      });
      setUsers(userRows);
    } catch {
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedSearch, userFilters.apiQuery, userId]);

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

  useEffect(() => {
    if (!userId || exploreMode === 'circles') return;
    void loadUsers();
  }, [userId, exploreMode, loadUsers]);

  // Auto-refresh disabled — was stacking discover API calls and triggering incomplete HTTP responses on device.

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await load();
      if (exploreMode !== 'circles') await loadUsers();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [exploreMode, load, loadUsers]);

  useEffect(() => {
    if (rowActions.actionError) setError(rowActions.actionError);
  }, [rowActions.actionError]);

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

  const circleRows = useMemo(
    () => items.filter((c) => circleMatchesDept(c, dept)),
    [items, dept]
  );
  const featuredCircleRows = useMemo(
    () =>
      [...circleRows]
        .sort((a, b) => {
          const activityDelta = Number(b.lastActivityAt || 0) - Number(a.lastActivityAt || 0);
          if (activityDelta !== 0) return activityDelta;
          return Number(b.memberCount || 0) - Number(a.memberCount || 0);
        })
        .slice(0, Math.min(4, circleRows.length)),
    [circleRows]
  );
  const featuredIds = useMemo(() => new Set(featuredCircleRows.map((c) => c.circleId)), [featuredCircleRows]);
  const moreCircleRows = useMemo(
    () => circleRows.filter((c) => !featuredIds.has(c.circleId)),
    [circleRows, featuredIds]
  );
  const filteredPublicCommunities = useMemo(
    () => publicCommunities.filter((pc) => privateCommunityMatchesDept(pc, dept)),
    [dept, publicCommunities]
  );

  const scrollContentPadding = useMemo(
    () => ({
      paddingHorizontal: 18,
      paddingTop: exploreMode === 'people' ? 0 : 8,
      paddingBottom: shellScrollPaddingBottom('floatingNav', insets.bottom, 52),
      maxWidth: listMaxWidth,
      alignSelf: 'center' as const,
      width: '100%' as const,
    }),
    [exploreMode, insets.bottom, listMaxWidth]
  );

  const exploreScrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    exploreScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [exploreMode]);

  const deptLabel = useCallback((id: MartDeptId) => t(`mart.chip.${id}`), [t]);

  const modalChips = useMemo(() => DEPT_ORDER.map((id) => ({ id, label: deptLabel(id) })), [deptLabel]);

  const contentW = Math.min(960, width) - 36;
  const spaceColW = Math.max(140, (contentW - GRID_GAP) / 2);

  const isDarkMart = theme.mode === 'dark';
  const circlesEmpty = circleRows.length === 0;
  const circleOfMonth = useMemo(
    () =>
      [...items].sort((a, b) => {
        const members = Number(b.memberCount || 0) - Number(a.memberCount || 0);
        if (members !== 0) return members;
        return Number(b.lastActivityAt || 0) - Number(a.lastActivityAt || 0);
      })[0] ?? null,
    [items]
  );
  const topCircles = useMemo(
    () =>
      [...items]
        .sort((a, b) => {
          const members = Number(b.memberCount || 0) - Number(a.memberCount || 0);
          if (members !== 0) return members;
          return Number(b.lastActivityAt || 0) - Number(a.lastActivityAt || 0);
        })
        .slice(0, 3),
    [items]
  );

  const emptyText =
    debouncedSearch || dept !== 'all'
      ? debouncedSearch
        ? t('discover.circles.empty.search')
        : t('mart.empty')
      : t('discover.circles.empty.default');

  const filteredUsers = useMemo(() => userFilters.filterUsers(users), [userFilters, users]);
  const aiStrongMatchCount = useMemo(
    () => (userFilters.aiInterestMatch ? userFilters.countAiStrongMatches(filteredUsers) : 0),
    [filteredUsers, userFilters]
  );
  const bestMatchContext = useMemo(
    () => ({
      viewerInterestTokens: userFilters.selfInterestTokens,
      viewerPreferredLang: userFilters.selfPreferredLang,
      viewerGender: userFilters.selfGender,
    }),
    [userFilters.selfGender, userFilters.selfInterestTokens, userFilters.selfPreferredLang]
  );
  const bestMatchUsers = useMemo(
    () => pickDiscoverBestMatchUsers(filteredUsers, bestMatchContext, BEST_MATCH_RAIL_MAX),
    [bestMatchContext, filteredUsers]
  );
  const bestMatchIds = useMemo(
    () => new Set(bestMatchUsers.map((u) => u.peerUserId)),
    [bestMatchUsers]
  );
  const browseUsers = useMemo(
    () => filteredUsers.filter((u) => !bestMatchIds.has(u.peerUserId)),
    [bestMatchIds, filteredUsers]
  );

  const openProfile = useCallback(
    (peerUserId: string) => {
      if (userId) prefetchUserPublicProfile(userId, peerUserId);
      const row = filteredUsers.find((u) => u.peerUserId === peerUserId);
      setProfilePreview(
        row && userId ? discoverUserToPublicProfilePreview(row, userId) : null
      );
      setProfileUserId(peerUserId);
    },
    [filteredUsers, userId]
  );

  const prefetchProfile = useCallback(
    (peerUserId: string) => {
      if (userId) prefetchUserPublicProfile(userId, peerUserId);
    },
    [userId]
  );

  useEffect(() => {
    if (!userId || exploreMode !== 'people' || bestMatchUsers.length === 0) return;
    bestMatchUsers.slice(0, 5).forEach((u) => prefetchUserPublicProfile(userId, u.peerUserId));
  }, [userId, exploreMode, bestMatchUsers]);

  const toggleAiInterestMatch = useCallback(() => {
    if (!userFilters.canUseAiInterestMatch) {
      Alert.alert(t('explore.filters.aiMatch'), t('explore.filters.aiMatch.noProfile'));
      return;
    }
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    userFilters.setAiInterestMatch((v) => !v);
  }, [t, userFilters]);

  const searchTrailing = useMemo(() => {
    const renderBarIcon = (
      key: string,
      label: string,
      active: boolean,
      onPress: () => void,
      Icon: LucideIcon
    ) => (
      <Pressable
        key={key}
        onPress={onPress}
        style={({ pressed }) => [
          styles.searchBarIconBtn,
          {
            backgroundColor: active ? theme.accentSoft : 'transparent',
            borderColor: active ? theme.accent : 'transparent',
            opacity: pressed ? 0.82 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        accessibilityHint={key === 'ai' ? t('explore.filters.aiMatch.hint') : undefined}
      >
        <Icon size={18} color={active ? theme.accent : theme.icon} strokeWidth={2.2} />
      </Pressable>
    );

    if (exploreMode === 'circles') {
      return renderBarIcon('filters', t('explore.filters.open'), dept !== 'all', () => setDeptModalOpen(true), SlidersHorizontal);
    }
    if (exploreMode === 'people') {
      return (
        <>
          {renderBarIcon(
            'filters',
            t('explore.filters.open'),
            userFilters.filtersActive,
            () => setFiltersOpen(true),
            SlidersHorizontal
          )}
          {renderBarIcon(
            'ai',
            t('explore.filters.aiMatch'),
            userFilters.aiInterestMatch,
            toggleAiInterestMatch,
            Sparkles
          )}
        </>
      );
    }
    return null;
  }, [dept, exploreMode, t, theme, toggleAiInterestMatch, userFilters.aiInterestMatch, userFilters.filtersActive]);

  const isDark = theme.mode === 'dark';
  const skeletonShimmer = isDark ? 'rgba(248, 250, 252, 0.14)' : 'rgba(255, 255, 255, 0.55)';
  const skeletonShimmerMuted = isDark ? 'rgba(248, 250, 252, 0.1)' : 'rgba(255, 255, 255, 0.4)';
  const skeletonBtn = isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.5)';

  const exploreSearchHeader = (
    <SearchHeader
      title={exploreTitle}
      brandMark
      value={searchInput}
      onChange={setSearchInput}
      placeholder={
        exploreMode === 'people' ? t('discoverUsers.search.placeholder') : t('mart.searchPlaceholder')
      }
      showCamera={false}
      searchTrailing={searchTrailing}
      topRowEnd={
        <SegmentTabs<ExploreMode>
          variant="brand"
          compact
          value={exploreMode}
          onChange={onExploreMode}
          options={[
            { key: 'circles', label: t('explore.mode.circles') },
            { key: 'people', label: t('explore.mode.people') },
          ]}
        />
      }
      topRowTrailing={
        onOpenCreatorStudio ? (
          <Pressable
            onPress={onOpenCreatorStudio}
            style={({ pressed }) => [
              styles.headerIconBtn,
              { backgroundColor: theme.inputBg, opacity: pressed ? 0.86 : 1 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Creator Studio"
          >
            <Briefcase size={20} color={theme.icon} strokeWidth={2.2} />
          </Pressable>
        ) : null
      }
    />
  );

  const exploreErrorBanner = error ? (
    <View
      style={[
        styles.errInline,
        { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
      ]}
    >
      <Text style={[styles.errInlineText, { color: theme.errorText }]} numberOfLines={2}>
        {error}
      </Text>
      <Pressable
        style={({ pressed }) => [
          styles.retryBtn,
          { backgroundColor: theme.surface, borderColor: theme.errorBorder },
          pressed && { opacity: 0.85 },
        ]}
        onPress={() => void onRefresh()}
        accessibilityRole="button"
        accessibilityLabel="Retry loading circles"
      >
        <Text style={[styles.retryBtnText, { color: theme.errorText }]}>Retry</Text>
      </Pressable>
    </View>
  ) : null;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.flexFill}>
        {exploreMode === 'circles' ? (
          <View style={[styles.headerAnchor, { backgroundColor: theme.bg }]}>
            {exploreSearchHeader}
            {exploreErrorBanner}
          </View>
        ) : null}

        {bootLoading ? (
          <View style={[styles.skeletonList, { maxWidth: listMaxWidth, alignSelf: 'center', width: '100%' }]}>
            {[0, 1, 2].map((k) => (
              <DiscoverSkeletonCard
                key={k}
                borderColor={theme.borderSubtle}
                cardBg={theme.skeletonLine}
                coverBg={theme.skeletonLine2}
                lineBg={skeletonShimmer}
                lineMutedBg={skeletonShimmerMuted}
                btnBg={skeletonBtn}
              />
            ))}
            <ActivityIndicator style={{ marginTop: 12 }} color={theme.textMuted} />
          </View>
        ) : (
          <ScrollView
            ref={exploreScrollRef}
            style={styles.scrollBody}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
            contentContainerStyle={scrollContentPadding}
            keyboardShouldPersistTaps="handled"
          >
            {exploreMode === 'people' ? (
              <View style={styles.peopleScrollHeader}>
                {exploreSearchHeader}
                {exploreErrorBanner}
              </View>
            ) : null}

            {exploreMode === 'circles' ? (
            <View style={styles.heroBlock}>
              <View
                style={[
                  styles.heroBanner,
                  { backgroundColor: theme.accent },
                  isDark && styles.heroBannerDark,
                ]}
              >
                <View style={styles.heroGlowA} />
                <View style={styles.heroGlowB} />
                <Text style={styles.heroTag}>{t('explore.circles.hero.tag')}</Text>
                <Text style={styles.heroHeadline}>
                  {`${t('explore.circles.hero.headline')} ${circleOfMonth ? circleOfMonth.title : '—'}`}
                </Text>
                {circleOfMonth ? (
                  <Text style={styles.heroSubline}>
                    {t('explore.circles.hero.subline').replace(
                      '{count}',
                      String(Math.max(0, Number(circleOfMonth.memberCount || 0)))
                    )}
                  </Text>
                ) : null}
                <View style={styles.heroAwardsRow}>
                  {[
                    { key: 'day', label: t('explore.circles.hero.award.day'), item: topCircles[0] ?? null },
                    { key: 'week', label: t('explore.circles.hero.award.week'), item: topCircles[1] ?? topCircles[0] ?? null },
                    { key: 'month', label: t('explore.circles.hero.award.month'), item: topCircles[2] ?? topCircles[0] ?? null },
                  ].map((entry) => (
                    <Pressable
                      key={entry.key}
                      onPress={() => {
                        if (!entry.item || !onOpenCircleInfo) return;
                        if (userId) prefetchCircleContext(userId, entry.item.slug || entry.item.circleId);
                        onOpenCircleInfo(
                          entry.item.slug || entry.item.circleId,
                          circleInfoPreviewFromDiscover(entry.item)
                        );
                      }}
                      disabled={!entry.item}
                      style={({ pressed }) => [
                        styles.heroAwardCard,
                        {
                          backgroundColor: 'rgba(255,255,255,0.14)',
                          borderColor: 'rgba(255,255,255,0.28)',
                          opacity: entry.item ? 1 : 0.72,
                          transform: [{ scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <Text style={styles.heroAwardLabel}>{entry.label}</Text>
                      <Text style={styles.heroAwardName} numberOfLines={1}>
                        {entry.item ? entry.item.title : t('common.comingSoon')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>
            ) : null}

            {exploreMode === 'circles' ? (
            <>
            <MartExploreSectionHeading
              title={t('mart.section.categories')}
              textColor={theme.text}
              accentColor={theme.accent}
              accentFg={theme.accentFg}
              segmentTrackBg={theme.segmentTrack}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.categoryStrip}
              contentContainerStyle={styles.categoryStripInner}
            >
              {DEPT_ORDER.map((id) => {
                const Icon = DEPT_LUCIDE[id];
                const active = dept === id;
                const well = categoryIconWell(id, isDarkMart);
                return (
                  <Pressable
                    key={id}
                    onPress={() => setDept(id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[
                      styles.categoryChip,
                      {
                        backgroundColor: active ? theme.accentSoft : theme.surface,
                        borderColor: active ? theme.accent : theme.borderSubtle,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.categoryChipIcon,
                        {
                          backgroundColor: well.bg,
                          borderColor: active ? theme.accent : well.border,
                        },
                      ]}
                    >
                      <Icon size={16} color={active ? theme.accent : theme.icon} strokeWidth={2.2} />
                    </View>
                    <Text
                      style={[styles.categoryChipLabel, { color: active ? theme.accent : theme.text }]}
                      numberOfLines={1}
                    >
                      {deptLabel(id)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            </>
            ) : null}

            {exploreMode === 'circles' && (dept !== 'all' || debouncedSearch) ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.activeFilterSummaryStrip}
                contentContainerStyle={styles.filterChipStripInner}
              >
                {dept !== 'all' ? (
                  <Pressable
                    onPress={() => setDept('all')}
                    style={[
                      styles.filterChip,
                      {
                        borderColor: theme.accent,
                        backgroundColor: theme.accentSoft,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('explore.circles.filters.filterBy').replace('{topic}', deptLabel(dept))}
                  >
                    <Text style={[styles.filterChipText, { color: theme.accent }]} numberOfLines={1}>
                      {`${t('explore.circles.filters.filterBy').replace('{topic}', deptLabel(dept))} ×`}
                    </Text>
                  </Pressable>
                ) : null}
                {debouncedSearch ? (
                  <Pressable
                    onPress={() => setSearchInput('')}
                    style={[
                      styles.filterChip,
                      {
                        borderColor: theme.accent,
                        backgroundColor: theme.accentSoft,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('explore.circles.filters.search').replace('{query}', debouncedSearch)}
                  >
                    <Text style={[styles.filterChipText, { color: theme.accent }]} numberOfLines={1}>
                      {`${t('explore.circles.filters.search').replace('{query}', debouncedSearch)} ×`}
                    </Text>
                  </Pressable>
                ) : null}
                {dept !== 'all' && debouncedSearch ? (
                  <Pressable
                    onPress={() => {
                      setDept('all');
                      setSearchInput('');
                    }}
                    style={[
                      styles.filterChip,
                      {
                        borderColor: theme.borderSubtle,
                        backgroundColor: theme.surface,
                      },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('explore.circles.filters.clearAll')}
                  >
                    <Text style={[styles.filterChipText, { color: theme.text }]} numberOfLines={1}>
                      {t('explore.circles.filters.clearAll')}
                    </Text>
                  </Pressable>
                ) : null}
              </ScrollView>
            ) : null}

            {exploreMode === 'people' ? (
              <View style={styles.sectionStackPeople}>
                {userFilters.activeFilterSummaries.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.activeFilterSummaryStrip}
                    contentContainerStyle={styles.filterChipStripInner}
                  >
                    {userFilters.activeFilterSummaries.map((chip) => (
                      <Pressable
                        key={chip.key}
                        onPress={chip.onClear}
                        style={[
                          styles.filterChip,
                          {
                            borderColor: theme.accent,
                            backgroundColor: theme.accentSoft,
                          },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={`${chip.label}, remove filter`}
                      >
                        <Text style={[styles.filterChipText, { color: theme.accent }]} numberOfLines={1}>
                          {chip.label} ×
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}

                {userFilters.aiInterestMatch && userFilters.canUseAiInterestMatch ? (
                  <Text style={[styles.aiRankedHint, { color: theme.textMuted }]}>
                    {t('explore.filters.aiMatch.ranked')}
                    {aiStrongMatchCount > 0
                      ? ` · ${t('explore.filters.aiMatch.strongMatches').replace('{count}', String(aiStrongMatchCount))}`
                      : ''}
                  </Text>
                ) : null}

                {bestMatchUsers.length > 0 ? (
                  <View style={styles.subSection}>
                    <Text style={[styles.subSectionTitle, { color: theme.text }]}>
                      {t('explore.people.bestMatchRail')}
                    </Text>
                    <Text style={[styles.bestMatchHint, { color: theme.textMuted }]}>
                      {t('explore.people.bestMatchHint')}
                    </Text>
                    <DiscoverUserActiveStrip
                      users={bestMatchUsers}
                      onPressProfile={openProfile}
                      onPrefetchProfile={prefetchProfile}
                      cinematic
                    />
                  </View>
                ) : null}

                {usersLoading ? (
                  <View style={styles.inlineLoading}>
                    <ActivityIndicator size="small" color={theme.accent} />
                    <Text style={[styles.inlineLoadingText, { color: theme.textMuted }]}>{t('explore.people.loading')}</Text>
                  </View>
                ) : null}

                {!usersLoading && users.length === 0 ? (
                  <View style={styles.centerBox}>
                    <AppListStateBlock kind="paragraph" layout="centered" text={t('explore.people.empty')} />
                  </View>
                ) : null}

                {!usersLoading && users.length > 0 && filteredUsers.length === 0 ? (
                  <View style={styles.centerBox}>
                    <AppListStateBlock
                      kind="paragraph"
                      layout="centered"
                      text={
                        userFilters.aiInterestMatch
                          ? t('explore.filters.aiMatch.empty')
                          : t('discoverUsers.empty.filteredOut')
                      }
                    />
                  </View>
                ) : null}

                {!usersLoading && browseUsers.length > 0 ? (
                  <View style={styles.browseSection}>
                    {bestMatchUsers.length > 0 ? (
                      <Text style={[styles.subSectionTitle, styles.subSectionTitleInset, { color: theme.text }]}>
                        {t('explore.people.everyone')}
                      </Text>
                    ) : null}
                    <DiscoverPersonList bleed contentPadH={18}>
                      {browseUsers.map((user, index) => (
                        <DiscoverPersonCardSwipeable
                          key={user.peerUserId}
                          user={user}
                          isFollowing={rowActions.isFollowing(user)}
                          showLiveRing={isUserOnTime(user)}
                          busy={rowActions.openingPeerId === user.peerUserId}
                          isLast={index === browseUsers.length - 1}
                          onPress={() => openProfile(user.peerUserId)}
                          onPressIn={() => prefetchProfile(user.peerUserId)}
                          onMessage={() => void rowActions.openMessage(user.peerUserId)}
                        />
                      ))}
                    </DiscoverPersonList>
                  </View>
                ) : null}
              </View>
            ) : null}

            {exploreMode === 'circles' && filteredPublicCommunities.length > 0 ? (
              <View style={styles.sectionStack}>
                <MartExploreSectionHeading
                  title={t('explore.circles.publicCommunities.title')}
                  textColor={theme.text}
                  accentColor={theme.accent}
                  accentFg={theme.accentFg}
                  segmentTrackBg={theme.segmentTrack}
                />
                <View style={[styles.spaceGrid, { gap: GRID_GAP }]}>
                  {filteredPublicCommunities.map((pc) => (
                    <Pressable
                      key={pc.id}
                      onPress={async () => {
                        if (!userId) return;
                        try {
                          if (!pc.isMember) await joinPublicPrivateCircleApi(userId, pc.id);
                          onOpenCircle(privateCircleRouteId(pc.id));
                        } catch (e) {
                          Alert.alert('Community', e instanceof Error ? e.message : 'Could not join');
                        }
                      }}
                      style={[
                        styles.publicPcCard,
                        { width: spaceColW, borderColor: theme.border, backgroundColor: theme.surface },
                      ]}
                    >
                      <Text style={[styles.publicPcTitle, { color: theme.text }]} numberOfLines={2}>
                        {pc.title}
                      </Text>
                      <Text style={[styles.publicPcMeta, { color: theme.textMuted }]}>
                        {pc.memberCount} members · {pc.communityCircleId}
                      </Text>
                      <Text style={[styles.publicPcCta, { color: theme.accent }]}>
                        {pc.isMember
                          ? t('explore.circles.publicCommunities.open')
                          : t('explore.circles.publicCommunities.join')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {exploreMode === 'circles' && featuredCircleRows.length > 0 ? (
              <View style={styles.sectionStack}>
                <MartExploreSectionHeading
                  title={t('mart.section.deals')}
                  textColor={theme.text}
                  accentColor={theme.accent}
                  accentFg={theme.accentFg}
                  segmentTrackBg={theme.segmentTrack}
                />
                <View style={[styles.spaceGrid, { gap: GRID_GAP }]}>
                  {featuredCircleRows.map((c) => {
                    const cta = c.isMember
                      ? t('mart.space.open')
                      : joiningId === c.circleId
                        ? t('mart.space.joining')
                        : t('mart.space.join');
                    return (
                      <View key={c.circleId} style={{ width: spaceColW }}>
                        <MartProductTile
                          variant="circle"
                          item={c}
                          density="compact"
                          compactWidth={spaceColW}
                          joining={joiningId === c.circleId}
                          badgeLabel={t('mart.space.badge')}
                          primaryLabel={cta}
                          onPrimary={() => void handleJoinOrOpen(c)}
                          onInfo={
                            onOpenCircleInfo
                              ? () => {
                                  if (userId) prefetchCircleContext(userId, c.slug || c.circleId);
                                  onOpenCircleInfo(c.slug || c.circleId, circleInfoPreviewFromDiscover(c));
                                }
                              : undefined
                          }
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {exploreMode === 'circles' && moreCircleRows.length > 0 ? (
              <View style={styles.sectionStack}>
                <MartExploreSectionHeading
                  title={t('mart.section.spaces')}
                  textColor={theme.text}
                  accentColor={theme.accent}
                  accentFg={theme.accentFg}
                  segmentTrackBg={theme.segmentTrack}
                />
                <View style={[styles.spaceGrid, { gap: GRID_GAP }]}>
                  {moreCircleRows.map((c) => {
                    const cta = c.isMember
                      ? t('mart.space.open')
                      : joiningId === c.circleId
                        ? t('mart.space.joining')
                        : t('mart.space.join');
                    return (
                      <View key={c.circleId} style={{ width: spaceColW }}>
                        <MartProductTile
                          variant="circle"
                          item={c}
                          density="compact"
                          compactWidth={spaceColW}
                          joining={joiningId === c.circleId}
                          badgeLabel={t('mart.space.badge')}
                          primaryLabel={cta}
                          onPrimary={() => void handleJoinOrOpen(c)}
                          onInfo={
                            onOpenCircleInfo
                              ? () => {
                                  if (userId) prefetchCircleContext(userId, c.slug || c.circleId);
                                  onOpenCircleInfo(c.slug || c.circleId, circleInfoPreviewFromDiscover(c));
                                }
                              : undefined
                          }
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {exploreMode === 'circles' && circlesEmpty ? (
              <View style={styles.centerBox}>
                <AppListStateBlock kind="paragraph" layout="centered" text={emptyText} />
              </View>
            ) : null}
          </ScrollView>
        )}

      </View>

      <CircleMartDepartmentsModal
        visible={deptModalOpen}
        onClose={() => setDeptModalOpen(false)}
        title={t('mart.dept.title')}
        hint={t('mart.dept.hint')}
        chips={modalChips}
        activeId={dept}
        onPick={(id) => setDept(id)}
      />

      <DiscoverUsersFilterSheet
        visible={filtersOpen}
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
        aiStrongMatchCount={aiStrongMatchCount}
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

      <UserProfileModal
        visible={Boolean(profileUserId)}
        sessionUserId={userId}
        targetUserId={profileUserId}
        initialProfile={profilePreview}
        darkMode={isDark}
        onClose={() => {
          setProfileUserId(null);
          setProfilePreview(null);
        }}
        onOpenDirectMessage={(peerUserId) => {
          setProfileUserId(null);
          void rowActions.openMessage(peerUserId);
        }}
      />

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
  flexFill: { flex: 1, position: 'relative', minHeight: 0 },
  scrollBody: { flex: 1, minHeight: 0 },
  peopleScrollHeader: {
    marginHorizontal: -18,
    marginBottom: 4,
  },
  safe: { flex: 1, backgroundColor: '#ffffff' },
  safeDark: { backgroundColor: '#000000' },
  headerAnchor: {
    borderBottomWidth: 0,
    borderBottomColor: 'transparent',
  },
  headerAnchorDark: {
    borderBottomColor: 'transparent',
  },
  heroBlock: { marginBottom: 14 },
  heroBanner: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 10px 24px rgba(15, 23, 42, 0.14)' },
      default: {},
    }),
  },
  heroBannerDark: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroTag: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
    textTransform: 'uppercase' as const,
  },
  heroHeadline: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 20,
    marginTop: 8,
    opacity: 0.98,
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeadTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.45 },
  sectionHeadAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionHeadActionText: { fontWeight: '700', fontSize: 13 },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    padding: 3,
    marginHorizontal: 12,
  },
  segmentedControlItem: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 6,
    minWidth: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedControlItemText: {
    fontSize: 14,
    fontWeight: '700',
  },
  heroSubline: {
    color: 'rgba(255,255,255,0.95)',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },
  heroGlowA: {
    position: 'absolute',
    right: -24,
    top: -10,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  heroGlowB: {
    position: 'absolute',
    left: -44,
    bottom: -62,
    width: 210,
    height: 210,
    borderRadius: 120,
    backgroundColor: 'rgba(3, 7, 18, 0.14)',
  },
  heroAwardsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  heroAwardCard: {
    flex: 1,
    minHeight: 60,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  heroAwardLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  heroAwardName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 3,
  },
  categoryStrip: {
    marginBottom: 6,
  },
  categoryStripInner: { gap: 10, paddingRight: 8, paddingBottom: 4 },
  categoryChip: {
    minHeight: 42,
    borderRadius: 999,
    borderWidth: 1,
    paddingLeft: 8,
    paddingRight: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  categoryChipIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipLabel: { fontSize: 13, fontWeight: '700' },
  sectionStack: { marginTop: 18 },
  sectionStackPeople: { marginTop: 0, gap: 0 },
  spaceGrid: { flexDirection: 'row', flexWrap: 'wrap' },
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
  centerBox: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20 },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionSub: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    marginTop: -4,
    marginBottom: 10,
  },
  activeFilterSummaryStrip: { marginBottom: 8, marginTop: 4 },
  aiRankedHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginBottom: 8,
  },
  filterChipStrip: { marginBottom: 4 },
  filterChipStripInner: { gap: 8, paddingRight: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
  },
  publicPcCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    minHeight: 120,
    justifyContent: 'space-between',
  },
  publicPcTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  publicPcMeta: { fontSize: 11, marginTop: 6 },
  publicPcCta: { fontSize: 13, fontWeight: '700', marginTop: 10 },
  filterChipMore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  subSection: { marginTop: 10, gap: 6 },
  subSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  bestMatchHint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    marginTop: 2,
    marginBottom: 2,
  },
  subSectionTitleInset: {
    paddingHorizontal: 18,
  },
  browseSection: { marginTop: 8, gap: 8 },
  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  inlineLoadingText: { fontSize: 13, fontWeight: '600' },
});
