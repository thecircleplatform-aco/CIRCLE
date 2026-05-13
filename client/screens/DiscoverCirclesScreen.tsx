import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { Briefcase, Home, LayoutGrid, Shirt, Smartphone, Users, Zap, type LucideIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import CircleMartDepartmentsModal from '../components/circleMart/CircleMartDepartmentsModal';
import MartProductTile from '../components/circleMart/MartProductTile';
import { SearchHeader } from '../components/SearchHeader';
import { AppListStateBlock } from '../components/ui/AppListStateBlock';
import { CircleLiveProvider, useCircleLiveSyncDiscoverIds } from '../contexts/CircleLiveContext';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { type MartDeptId } from '../lib/circleMartCatalog';
import { discoverCirclesApi, discoverUsersForDmApi, joinCircleApi, type DiscoverCircle, type DiscoverableDmUser } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';

type Props = {
  darkMode?: boolean;
  webPathname?: string;
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
  onOpenCreatorStudio?: () => void;
};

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
  showSegmentedControl?: boolean;
  segmentedControlOptions?: string[];
  onSegmentedControlChange?: (selectedIndex: number) => void;
  selectedSegmentedControlIndex?: number;
};

function MartExploreSectionHeading({ title, actionLabel, onAction, textColor, accentColor, showSegmentedControl, segmentedControlOptions, onSegmentedControlChange, selectedSegmentedControlIndex }: SectionHeadingProps) {
  return (
    <View style={styles.sectionHeadRow}>
      <Text style={[styles.sectionHeadTitle, { color: textColor }]}>{title}</Text>
      {segmentedControlOptions && (
        <View style={styles.segmentedControl}>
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
                { color: selectedSegmentedControlIndex === index ? '#ffffff' : textColor }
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

function UserTile({ user, darkMode, theme }: { user: DiscoverableDmUser; darkMode: boolean; theme: any }) {
  return (
    <View style={[styles.userTile, darkMode && styles.userTileDark]}>
      <View style={styles.userAvatarContainer}>
        {user.avatarUrl ? (
          <View style={[styles.userAvatar, { backgroundColor: theme.surface }]}>
            <Text style={styles.userAvatarText}>{user.displayName.charAt(0).toUpperCase()}</Text>
          </View>
        ) : (
          <View style={[styles.userAvatar, { backgroundColor: theme.accent }]}>
            <Text style={styles.userAvatarText}>{user.displayName.charAt(0).toUpperCase()}</Text>
          </View>
        )}
      </View>
      <View style={styles.userInfo}>
        <Text style={[styles.userName, { color: theme.text }]} numberOfLines={1}>{user.displayName}</Text>
        {user.bio ? <Text style={[styles.userBio, { color: theme.textMuted }]} numberOfLines={2}>{user.bio}</Text> : null}
        {user.interests && user.interests.length > 0 ? (
          <View style={styles.userInterests}>
            {user.interests.slice(0, 3).map((interest, idx) => (
              <View key={idx} style={[styles.interestTag, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.interestTagText, { color: theme.accent }]}>{interest}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function DiscoverCirclesScreenInner({
  darkMode = false,
  onOpenCircle,
  onOpenCircleInfo,
  onOpenCreatorStudio,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const exploreTitle = t('nav.explore');

  const listMaxWidth = Math.min(960, width);

  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoverCircle[]>([]);
  const [users, setUsers] = useState<DiscoverableDmUser[]>([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [bootLoading, setBootLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [dept, setDept] = useState<MartDeptId>('all');
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [selectedSegment, setSelectedSegment] = useState(0); // 0 = Circles, 1 = Users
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
    
    // Load users
    try {
      const userRows = await discoverUsersForDmApi(s.userId, {
        limit: FETCH_LIMIT,
        search: debouncedSearch || undefined,
      });
      setUsers(userRows);
    } catch (e) {
      // If users API fails, just set empty array
      setUsers([]);
    }
    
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

  const listPadding = useMemo(
    () => ({
      paddingHorizontal: 18,
      paddingTop: 8,
      paddingBottom: 198 + Math.max(insets.bottom, 10),
      maxWidth: listMaxWidth,
      alignSelf: 'center' as const,
      width: '100%' as const,
    }),
    [insets.bottom, listMaxWidth]
  );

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
    debouncedSearch || dept !== 'all' ? t('mart.empty') : t('discover.circles.empty.default');

  return (
    <SafeAreaView style={[styles.safe, darkMode && styles.safeDark]} edges={['top', 'left', 'right']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={styles.flexFill}>
        <View style={[styles.headerAnchor, darkMode && styles.headerAnchorDark]}>
          <SearchHeader
            title={exploreTitle}
            value={searchInput}
            onChange={setSearchInput}
            placeholder={t('mart.searchPlaceholder')}
            showCamera={false}
            rightActionIcon={Briefcase}
            rightActionLabel="Creator Studio"
            onRightActionPress={onOpenCreatorStudio}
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
          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
            contentContainerStyle={listPadding}
          >
            <View style={styles.heroBlock}>
              <View style={[styles.heroBanner, { backgroundColor: theme.accent }, darkMode && styles.heroBannerDark]}>
                <View style={styles.heroGlowA} />
                <View style={styles.heroGlowB} />
                <Text style={styles.heroTag}>Top circles</Text>
                <Text style={styles.heroHeadline}>Circle of the month: {circleOfMonth ? circleOfMonth.title : '—'}</Text>
                {circleOfMonth ? <Text style={styles.heroSubline}>{Math.max(0, Number(circleOfMonth.memberCount || 0))} members joined</Text> : null}
                <View style={styles.heroAwardsRow}>
                  {[
                    { key: 'day', label: 'Circle of day', item: topCircles[0] ?? null },
                    { key: 'week', label: 'Circle of week', item: topCircles[1] ?? topCircles[0] ?? null },
                    { key: 'month', label: 'Circle of month', item: topCircles[2] ?? topCircles[0] ?? null },
                  ].map((entry) => (
                    <Pressable
                      key={entry.key}
                      onPress={() => (entry.item ? onOpenCircleInfo?.(entry.item.slug || entry.item.circleId) : undefined)}
                      disabled={!entry.item}
                      style={({ hovered, pressed }) => [
                        styles.heroAwardCard,
                        {
                          backgroundColor: 'rgba(255,255,255,0.14)',
                          borderColor: 'rgba(255,255,255,0.28)',
                          opacity: entry.item ? 1 : 0.72,
                          transform: [{ translateY: hovered ? -2 : 0 }, { scale: pressed ? 0.985 : 1 }],
                        },
                      ]}
                    >
                      <Text style={styles.heroAwardLabel}>{entry.label}</Text>
                      <Text style={styles.heroAwardName} numberOfLines={1}>
                        {entry.item ? entry.item.title : 'Coming soon'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            </View>

            <MartExploreSectionHeading title={t('mart.section.categories')} textColor={theme.text} accentColor={theme.accent} />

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

            <View style={styles.sectionStack}>
              <MartExploreSectionHeading
                title="Explore"
                textColor={theme.text}
                accentColor={theme.accent}
                showSegmentedControl={true}
                segmentedControlOptions={['Circles', 'Users']}
                onSegmentedControlChange={setSelectedSegment}
                selectedSegmentedControlIndex={selectedSegment}
                actionLabel="Create"
                onAction={onOpenCreatorStudio}
              />
            </View>

            {selectedSegment === 1 ? (
              <View style={styles.sectionStack}>
                {users.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.usersStrip}
                    contentContainerStyle={styles.usersStripInner}
                  >
                    {users.map((user) => (
                      <View key={user.peerUserId} style={{ width: 160, marginRight: 12 }}>
                        <UserTile user={user} darkMode={darkMode} theme={theme} />
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <View style={styles.centerBox}>
                    <AppListStateBlock kind="paragraph" layout="centered" text="No users found" />
                  </View>
                )}
              </View>
            ) : null}

            {selectedSegment === 0 && featuredCircleRows.length > 0 ? (
              <View style={styles.sectionStack}>
                <MartExploreSectionHeading title={t('mart.section.deals')} textColor={theme.text} accentColor={theme.accent} />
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
                          onInfo={onOpenCircleInfo ? () => onOpenCircleInfo(c.slug || c.circleId) : undefined}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {selectedSegment === 0 && moreCircleRows.length > 0 ? (
              <View style={styles.sectionStack}>
                <MartExploreSectionHeading title={t('mart.section.spaces')} textColor={theme.text} accentColor={theme.accent} />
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
                          onInfo={onOpenCircleInfo ? () => onOpenCircleInfo(c.slug || c.circleId) : undefined}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {circlesEmpty ? (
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
  flexFill: { flex: 1, position: 'relative' },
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
  userTile: {
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    backgroundColor: '#ffffff',
  },
  userTileDark: {
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0f172a',
  },
  userAvatarContainer: {
    marginBottom: 10,
    alignItems: 'center',
  },
  userAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '800',
  },
  userInfo: {
    alignItems: 'center',
  },
  userName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  userBio: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 8,
  },
  userInterests: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
  },
  interestTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  interestTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  usersStrip: {
    marginBottom: 6,
  },
  usersStripInner: { paddingRight: 18 },
});
