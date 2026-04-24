import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ViewToken } from 'react-native';
import { Plus, Search, SlidersHorizontal, X } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppScreenHeader } from '../../components/AppScreenHeader';
import { UserProfileModal } from '../../components/UserProfileModal';
import QuickDropComposer from '../../components/drops/QuickDropComposer';
import AdvancedDropEditor from '../../components/drops/AdvancedDropEditor';
import DropCard from '../../components/drops/DropCard';
import SuggestedCircleCard from '../../components/drops/SuggestedCircleCard';
import { TranslationPanel } from '../../components/TranslationPanel';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { ensureSession } from '../../lib/circleSession';
import { discoverCirclesApi, joinCircleApi } from '../../lib/circleSpacesApi';
import {
  createDropApi,
  fetchDropsFeed,
  fetchSuggestedCirclesApi,
  joinCircleFromDropApi,
  editDropApi,
  deleteDropApi,
  setCircleCreatorApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropFeedMode,
  type DropPost,
  type DropPostType,
  type SuggestedCircle,
} from '../../lib/dropsApi';
import RepliesScreen from '../RepliesScreen';
import { translateText } from '../../lib/translateApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { navSelectionHaptic, uiImpactLight } from '../../lib/haptics';
import { loadDropsTopicProfile, saveDropsTopicProfile } from '../../lib/dropsTopicProfileStorage';
import { DROPS_NEW_PATH, SAVED_DROPS_PATH, isDropsNewPath } from '../../lib/chatRoute';
import { connectDropsUploadSocket, retryDropUpload, useDropsUploadProgress } from '../../lib/dropsUploadProgress';
import { useAuthStore } from '../../hooks/useAuthStore';
import { circleApiBaseUrl } from '../../lib/circleApiEnv';
import { io, type Socket } from 'socket.io-client';

const TABS: { id: DropFeedMode; label: string }[] = [
  { id: 'for_you', label: 'For You' },
  { id: 'circling', label: 'Circling' },
  { id: 'latest', label: 'Latest' },
  { id: 'trending', label: 'Trending' },
];

let WebMotionDiv: React.ComponentType<any> | null = null;
if (Platform.OS === 'web') {
  try {
    WebMotionDiv = require('framer-motion').motion.div;
  } catch {
    WebMotionDiv = null;
  }
}

type ListRow =
  | { type: 'post'; item: DropPost }
  | { type: 'suggested'; item: SuggestedCircle };

const DROPS_SEARCH_HISTORY_LIMIT = 10;

export default function DropsScreen() {
  const { session } = useAuthStore();
  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const uploadProgress = useDropsUploadProgress();
  const isZh = lang === 'zh';
  const [userId, setUserId] = useState<string | null>(null);
  const [viewerDisplayName, setViewerDisplayName] = useState('');
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const [mode, setMode] = useState<DropFeedMode>('for_you');
  const [topic, setTopic] = useState<string | null>(null);
  const [repliesPost, setRepliesPost] = useState<DropPost | null>(null);
  const [items, setItems] = useState<DropPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quickComposerOpen, setQuickComposerOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [suggestedCircles, setSuggestedCircles] = useState<SuggestedCircle[]>([]);
  const [composeTargets, setComposeTargets] = useState<Array<{ circleId: string; title: string }>>([]);
  const [translationPanel, setTranslationPanel] = useState<{
    originalText: string;
    translatedText: string;
    languageLabel: string;
  } | null>(null);
  const [creatorProfileUserId, setCreatorProfileUserId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<'drops' | 'users'>('drops');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDraft, setSearchDraft] = useState('');
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [showFilterMenu, setShowFilterMenu] = useState(false);
  const [showTopRow, setShowTopRow] = useState(true);
  const [topicInterest, setTopicInterest] = useState<Record<string, number>>({});
  const [circleInterest, setCircleInterest] = useState<Record<string, number>>({});
  const [selectedCircleId, setSelectedCircleId] = useState<string | null>(null);
  const [circleFilterSearch, setCircleFilterSearch] = useState('');
  const [expandedUploadId, setExpandedUploadId] = useState<number | null>(null);
  const lastScrollY = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didHydrateProfile = useRef(false);
  const feedSocketRef = useRef<Socket | null>(null);
  const lastLiveRefreshRef = useRef(0);
  const searchHistoryStorageKey = useMemo(
    () => (userId ? `circle:drops:search-history:${userId}` : null),
    [userId]
  );

  useEffect(() => {
    void (async () => {
      try {
        const s = await ensureSession();
        setUserId(s.userId);
        setViewerDisplayName(s.displayName || (isZh ? 'Circle 用户' : 'Circle user'));
        setViewerAvatarUrl(s.avatarUrl ?? null);
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      }
    })();
  }, [isZh, t]);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ListRow>[] }) => {
      const row = viewableItems.find((v) => v.isViewable && v.item?.type === 'post');
      if (row?.item?.type === 'post') {
        setVisiblePostId(row.item.item.id);
        const postTopic = String(row.item.item.topic || '').trim().toLowerCase();
        const postCircleId = row.item.item.circleId ? String(row.item.item.circleId) : '';
        if (postTopic) {
          setTopicInterest((prev) => ({ ...prev, [postTopic]: (prev[postTopic] || 0) + 1 }));
        }
        if (postCircleId) {
          setCircleInterest((prev) => ({ ...prev, [postCircleId]: (prev[postCircleId] || 0) + 1 }));
        }
      }
      else if (!viewableItems.some((v) => v.isViewable)) setVisiblePostId(null);
    },
    []
  );

  const feedMode = mode === 'following' ? 'circling' : mode;

  const refresh = useCallback(
    async (opts?: { pull?: boolean }) => {
      if (!userId) return;
      const pull = Boolean(opts?.pull);
      if (pull) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const topicFilter = feedMode === 'for_you' && topic ? topic.toLowerCase() : undefined;
        const feed = await fetchDropsFeed(userId, {
          mode: feedMode,
          topic: topicFilter,
          limit: 20,
          circleId: selectedCircleId || undefined,
        });
        setItems(feed.items);
        setNextCursor(feed.nextCursor);

        const [circlesResult, suggestionsResult] = await Promise.allSettled([
          discoverCirclesApi(userId, { limit: 24 }),
          fetchSuggestedCirclesApi(userId, 4),
        ]);
        if (circlesResult.status === 'fulfilled') {
          setComposeTargets(circlesResult.value.map((c) => ({ circleId: c.circleId, title: c.title })));
        }
        if (suggestionsResult.status === 'fulfilled') {
          setSuggestedCircles(suggestionsResult.value);
        } else {
          setSuggestedCircles([]);
        }
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        if (pull) setRefreshing(false);
        else setLoading(false);
      }
    },
    [feedMode, topic, userId, t, selectedCircleId]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      didHydrateProfile.current = false;
      return;
    }
    void (async () => {
      const profile = await loadDropsTopicProfile(userId);
      if (cancelled) return;
      if (profile) {
        setTopicInterest(profile.topicInterest || {});
        setCircleInterest(profile.circleInterest || {});
        setSelectedCircleId(profile.selectedCircleId ?? null);
      }
      didHydrateProfile.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || !didHydrateProfile.current) return;
    void saveDropsTopicProfile(userId, { topicInterest, circleInterest, selectedCircleId });
  }, [userId, topicInterest, circleInterest, selectedCircleId]);

  useEffect(() => {
    if (mode !== 'for_you' && topic) setTopic(null);
  }, [mode, topic]);

  const onLoadMore = useCallback(async () => {
    if (!userId || !nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const topicFilter = feedMode === 'for_you' && topic ? topic.toLowerCase() : undefined;
      const out = await fetchDropsFeed(userId, {
        mode: feedMode,
        topic: topicFilter,
        cursor: nextCursor,
        limit: 20,
        circleId: selectedCircleId || undefined,
      });
      setItems((prev) => [...prev, ...out.items]);
      setNextCursor(out.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [feedMode, loadingMore, loading, nextCursor, topic, userId, selectedCircleId]);

  const listData = useMemo(() => {
    const merged: ListRow[] = [];
    items.forEach((it, idx) => {
      merged.push({ type: 'post', item: it });
      if (idx === 2 && suggestedCircles[0]) merged.push({ type: 'suggested', item: suggestedCircles[0] });
      if (idx === 7 && suggestedCircles[1]) merged.push({ type: 'suggested', item: suggestedCircles[1] });
    });
    return merged;
  }, [items, suggestedCircles]);

  const feedTopicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const post of items) {
      const key = String(post.topic || '').trim().toLowerCase();
      if (!key) continue;
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [items]);

  const circleOptions = useMemo(() => {
    const map = new Map<string, { circleId: string; title: string; count: number }>();
    for (const circle of composeTargets) {
      const id = String(circle.circleId);
      const title = circle.title?.trim() || 'Circle';
      if (!map.has(id)) {
        map.set(id, { circleId: id, title, count: 0 });
      }
    }
    for (const post of items) {
      if (!post.circleId) continue;
      const id = String(post.circleId);
      const title = post.circleTitle?.trim() || 'Circle';
      const prev = map.get(id);
      if (prev) prev.count += 1;
      else map.set(id, { circleId: id, title, count: 1 });
    }
    return [...map.values()].sort((a, b) => {
      const aScore = a.count + (circleInterest[a.circleId] || 0) * 3;
      const bScore = b.count + (circleInterest[b.circleId] || 0) * 3;
      if (bScore !== aScore) return bScore - aScore;
      return a.title.localeCompare(b.title);
    });
  }, [items, circleInterest]);
  const topCircleOptions = useMemo(() => circleOptions.slice(0, 5), [circleOptions]);
  const searchableCircleOptions = useMemo(() => {
    const needle = circleFilterSearch.trim().toLowerCase();
    if (!needle) return circleOptions;
    return circleOptions.filter((c) => c.title.toLowerCase().includes(needle));
  }, [circleFilterSearch, circleOptions]);
  const activeCircleLabel = useMemo(() => {
    if (!selectedCircleId) return null;
    const hit = circleOptions.find((c) => c.circleId === selectedCircleId);
    return hit?.title || null;
  }, [circleOptions, selectedCircleId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchDraft);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    let cancelled = false;
    if (!searchHistoryStorageKey) {
      setSearchHistory([]);
      return;
    }
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(searchHistoryStorageKey);
        if (cancelled) return;
        const parsed = raw ? JSON.parse(raw) : [];
        setSearchHistory(Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string').slice(0, DROPS_SEARCH_HISTORY_LIMIT) : []);
      } catch {
        if (!cancelled) setSearchHistory([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchHistoryStorageKey]);

  const saveSearchHistory = useCallback(
    (next: string[]) => {
      setSearchHistory(next);
      if (!searchHistoryStorageKey) return;
      void AsyncStorage.setItem(searchHistoryStorageKey, JSON.stringify(next.slice(0, DROPS_SEARCH_HISTORY_LIMIT))).catch(() => {});
    },
    [searchHistoryStorageKey]
  );

  const submitSearchTerm = useCallback(
    (rawTerm: string) => {
      const term = rawTerm.trim();
      if (!term) return;
      const deduped = [term, ...searchHistory.filter((h) => h.toLowerCase() !== term.toLowerCase())].slice(
        0,
        DROPS_SEARCH_HISTORY_LIMIT
      );
      saveSearchHistory(deduped);
      setSearchDraft(term);
      setSearchQuery(term);
    },
    [saveSearchHistory, searchHistory]
  );

  const searchNeedle = searchQuery.trim().toLowerCase();
  const filteredListData = useMemo(() => {
    const byCircle = listData.filter((row) => {
      if (!selectedCircleId) return true;
      if (row.type === 'suggested') return false;
      return row.type === 'post' && String(row.item.circleId || '') === String(selectedCircleId);
    });
    if (!searchNeedle) return byCircle;
    return byCircle.filter((row) => {
      if (row.type !== 'post') return false;
      if (searchScope === 'users') {
        return row.item.authorName.toLowerCase().includes(searchNeedle);
      }
      return (
        row.item.text.toLowerCase().includes(searchNeedle) ||
        row.item.originalText.toLowerCase().includes(searchNeedle) ||
        row.item.topic.toLowerCase().includes(searchNeedle) ||
        row.item.circleTitle.toLowerCase().includes(searchNeedle)
      );
    });
  }, [listData, searchNeedle, searchScope, selectedCircleId]);

  const isDark = theme.mode === 'dark';
  const dropsSurfaceBg = theme.dropCardBg || theme.bg;
  const headerIconBg = isDark ? 'rgba(34, 158, 217, 0.15)' : 'rgba(34, 158, 217, 0.12)';
  const headerIconBorder = isDark ? 'rgba(34, 158, 217, 0.45)' : 'rgba(34, 158, 217, 0.32)';

  const onFeedScroll = useCallback((event: { nativeEvent: { contentOffset: { y: number } } }) => {
    const y = event.nativeEvent.contentOffset.y;
    const delta = y - lastScrollY.current;
    if (y <= 20) {
      if (!showTopRow) setShowTopRow(true);
      lastScrollY.current = y;
      return;
    }
    if (delta > 8 && y > 64 && showTopRow) {
      setShowTopRow(false);
    } else if (delta < -8 && !showTopRow) {
      setShowTopRow(true);
    }
    lastScrollY.current = y;
  }, [showTopRow]);

  const bumpCircleInterest = useCallback((circleId: string | null, amount = 3) => {
    if (!circleId) return;
    setCircleInterest((prev) => ({ ...prev, [circleId]: (prev[circleId] || 0) + amount }));
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const syncFromPath = () => {
      const path = (window.location.pathname || '').replace(/\/$/, '').toLowerCase() || '/';
      setAdvancedOpen(isDropsNewPath(path));
    };
    syncFromPath();
    window.addEventListener('popstate', syncFromPath);
    return () => window.removeEventListener('popstate', syncFromPath);
  }, []);

  useEffect(() => {
    connectDropsUploadSocket(session?.accessToken ?? null);
  }, [session?.accessToken]);

  useEffect(() => {
    if (!session?.accessToken) return;
    const socket = io(circleApiBaseUrl(), {
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      timeout: 20000,
    });
    feedSocketRef.current = socket;
    socket.on('connect', () => {
      socket.emit('identify_app', { accessToken: session.accessToken }, () => {
        /* ack optional */
      });
    });
    socket.on('drops_feed_updated', () => {
      const nowTs = Date.now();
      if (nowTs - lastLiveRefreshRef.current < 1200) return;
      lastLiveRefreshRef.current = nowTs;
      void refresh();
    });
    return () => {
      socket.disconnect();
      feedSocketRef.current = null;
    };
  }, [session?.accessToken, refresh]);

  useEffect(() => {
    if (!userId) return;
    const timer = setInterval(() => {
      void refresh();
    }, 25000);
    return () => clearInterval(timer);
  }, [userId, refresh]);

  return (
    <View style={[styles.root, { backgroundColor: dropsSurfaceBg }]}>
      <View
        style={[styles.dropsHeaderStack, showFilterMenu && styles.dropsHeaderStackMenuOpen]}
        pointerEvents="box-none"
      >
      <AppScreenHeader
        style={{ backgroundColor: dropsSurfaceBg }}
        title={isZh ? '动态' : 'Drops'}
        end={
          <View style={styles.headerInlineControls}>
            <View
              style={[
                styles.headerSearchWrap,
                styles.headerSearchInline,
                {
                  backgroundColor: '#FFFFFF',
                  borderColor: 'rgba(15, 23, 42, 0.2)',
                },
              ]}
            >
              <Search size={16} color={theme.accent} strokeWidth={2.4} />
              <TextInput
                value={searchDraft}
                onChangeText={setSearchDraft}
                onFocus={() => setSearchOpen(true)}
                onSubmitEditing={() => {
                  submitSearchTerm(searchDraft);
                  setSearchOpen(false);
                }}
                placeholder={searchScope === 'drops' ? (isZh ? '搜索动态…' : 'Search drops...') : isZh ? '搜索用户…' : 'Search users...'}
                placeholderTextColor={theme.placeholder}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                style={[styles.headerSearchInput, { color: theme.text }]}
                accessibilityLabel={isZh ? '搜索动态或用户' : 'Search drops or users'}
              />
              {searchDraft.trim().length ? (
                <Pressable
                  onPress={() => {
                    setSearchDraft('');
                    setSearchQuery('');
                  }}
                  style={styles.headerSearchClearBtn}
                  accessibilityRole="button"
                  accessibilityLabel={isZh ? '清除搜索内容' : 'Clear search input'}
                >
                  <X size={14} color={theme.textMuted} strokeWidth={2.6} />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={() => setShowFilterMenu((v) => !v)}
              style={({ pressed }) => [
                styles.headerIconBtn,
                styles.headerFilterCorner,
                {
                  backgroundColor: headerIconBg,
                  borderColor: headerIconBorder,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={isZh ? 'Open drops filter' : 'Open drops filter'}
            >
              <SlidersHorizontal size={17} color={theme.accent} strokeWidth={2.4} />
            </Pressable>
          </View>
        }
        afterTitle={
          <View style={styles.headerBody}>
            {activeCircleLabel ? (
              <View style={[styles.activeFilterBadge, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                <Text style={[styles.activeFilterBadgeText, { color: theme.accent }]} numberOfLines={1}>
                  {activeCircleLabel}
                </Text>
              </View>
            ) : null}
            {uploadProgress.active ? (
              <View style={[styles.uploadBarWrap, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}>
                <View style={styles.uploadBarHead}>
                  <Text style={[styles.uploadLabel, { color: theme.text }]} numberOfLines={1}>
                    {uploadProgress.label || (isZh ? '上传中' : 'Uploading')}
                  </Text>
                  <Text style={[styles.uploadPct, { color: theme.accent }]}>
                    {Math.max(1, uploadProgress.percentage)}%
                  </Text>
                </View>
                <View style={[styles.uploadTrack, { backgroundColor: theme.inputBg }]}>
                  <View
                    style={[
                      styles.uploadFill,
                      {
                        backgroundColor: theme.accent,
                        width: `${Math.max(1, Math.min(100, uploadProgress.percentage))}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.uploadMeta, { color: theme.textMuted }]} numberOfLines={1}>
                  {uploadProgress.phase === 'processing'
                    ? (isZh ? '处理中…' : 'Processing...')
                    : uploadProgress.etaSec != null
                      ? isZh
                        ? `预计 ${uploadProgress.etaSec}s`
                        : `ETA ${uploadProgress.etaSec}s`
                      : uploadProgress.message || (isZh ? '上传中…' : 'Uploading...')}
                </Text>
              </View>
            ) : null}
            {uploadProgress.history.length ? (
              <View style={[styles.uploadHistoryWrap, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}>
                {uploadProgress.history.map((item) => (
                  <Pressable
                    key={`${item.id}-${item.finishedAt}`}
                    style={styles.uploadHistoryItem}
                    onPress={() => setExpandedUploadId((prev) => (prev === item.id ? null : item.id))}
                  >
                    <View style={styles.uploadHistoryRow}>
                      <Text
                        style={[
                          styles.uploadHistoryStatus,
                          { color: item.status === 'done' ? theme.accent : '#dc2626' },
                        ]}
                      >
                        {item.status === 'done' ? (isZh ? '完成' : 'Done') : (isZh ? '失败' : 'Failed')}
                      </Text>
                      <Text style={[styles.uploadHistoryLabel, { color: theme.text }]} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <Text style={[styles.uploadHistoryPct, { color: theme.textMuted }]}>
                        {Math.max(0, Math.min(100, item.percentage))}%
                      </Text>
                    </View>
                    {expandedUploadId === item.id ? (
                      <View style={styles.uploadHistoryExpanded}>
                        <Text style={[styles.uploadHistoryMessage, { color: theme.textMuted }]}>
                          {item.message || (item.status === 'done' ? (isZh ? '上传完成。' : 'Upload completed.') : (isZh ? '上传失败。' : 'Upload failed.'))}
                        </Text>
                        {item.status === 'error' && item.canRetry ? (
                          <Pressable
                            style={[styles.uploadRetryBtn, { borderColor: theme.accent, backgroundColor: theme.accentSoft }]}
                            onPress={() => {
                              void retryDropUpload(item.id);
                            }}
                          >
                            <Text style={[styles.uploadRetryText, { color: theme.accent }]}>
                              {isZh ? '重试' : 'Retry'}
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            {showFilterMenu ? (
              <View style={[styles.filterMenu, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.filterMenuHeading, { color: theme.text }]}>
                  {isZh ? '按社区筛选' : 'Filter by community'}
                </Text>
                <Text style={[styles.filterMenuSub, { color: theme.textMuted }]}>
                  {isZh ? '列表仅包含所选圈子下的动态。' : 'The feed only loads posts published in the selected space.'}
                </Text>
                <TextInput
                  value={circleFilterSearch}
                  onChangeText={setCircleFilterSearch}
                  placeholder={isZh ? '搜索社区…' : 'Search communities…'}
                  placeholderTextColor={theme.placeholder}
                  autoCorrect={false}
                  autoCapitalize="none"
                  style={[
                    styles.circleSearchInput,
                    { color: theme.text, backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                  ]}
                />
                <ScrollView
                  style={styles.filterListScroll}
                  nestedScrollEnabled
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  <Pressable
                    style={[
                      styles.filterRowItem,
                      {
                        borderColor: !selectedCircleId ? theme.accent : theme.inputBorder,
                        backgroundColor: !selectedCircleId ? theme.accentSoft : 'transparent',
                      },
                    ]}
                    onPress={() => setSelectedCircleId(null)}
                  >
                    <Text style={[styles.filterRowLabel, { color: theme.text }]} numberOfLines={1}>
                      {isZh ? '全部社区' : 'All communities'}
                    </Text>
                    {!selectedCircleId ? (
                      <Text style={[styles.filterRowMark, { color: theme.accent }]}>✓</Text>
                    ) : (
                      <View style={styles.filterRowMarkSpacer} />
                    )}
                  </Pressable>
                  {searchableCircleOptions.map((c) => {
                    const active = String(selectedCircleId || '') === String(c.circleId);
                    return (
                      <Pressable
                        key={c.circleId}
                        style={[
                          styles.filterRowItem,
                          {
                            borderColor: active ? theme.accent : theme.inputBorder,
                            backgroundColor: active ? theme.accentSoft : 'transparent',
                          },
                        ]}
                        onPress={() => {
                          setSelectedCircleId(active ? null : c.circleId);
                          bumpCircleInterest(c.circleId, 4);
                          setCircleFilterSearch('');
                        }}
                      >
                        <Text style={[styles.filterRowLabel, { color: theme.text }]} numberOfLines={1}>
                          {c.title}
                        </Text>
                        {active ? (
                          <Text style={[styles.filterRowMark, { color: theme.accent }]}>✓</Text>
                        ) : (
                          <View style={styles.filterRowMarkSpacer} />
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
            {/* Floating strip is rendered in list layer, not header canvas. */}
          </View>
        }
      />
      </View>
      <View style={[styles.listWrap, showFilterMenu && styles.listWrapBehindMenu]}>
          {WebMotionDiv ? (
            <WebMotionDiv
              initial={{ y: -16, opacity: 0 }}
              animate={{ y: showTopRow ? 0 : -18, opacity: showTopRow ? 1 : 0, scale: showTopRow ? 1 : 0.98 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24, mass: 0.7 }}
              style={styles.motionFloating}
            >
              <View
                style={[
                  styles.topicSection,
                  {
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.6)' : 'rgba(255, 255, 255, 0.82)',
                    borderColor: theme.dropsChipBorder,
                    pointerEvents: showTopRow ? 'auto' : 'none',
                  },
                ]}
              >
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sharedRow} style={styles.tabsScroll}>
                  {TABS.map((tab) => {
                    const active = tab.id === feedMode;
                    return (
                      <Pressable
                        key={tab.id}
                        style={({ pressed }) => [
                          styles.tabChip,
                          {
                            borderColor: active ? theme.dropsChipBorderActive : theme.dropsChipBorder,
                            backgroundColor: active ? theme.dropsChipBgActive : theme.dropsChipBg,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${tab.label} feed`}
                        onPress={() => {
                          navSelectionHaptic();
                          setMode(tab.id);
                        }}
                      >
                        <Text style={[styles.tabChipText, { color: active ? theme.dropsChipTextActive : theme.dropsChipText }]}>
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                  {topCircleOptions.map((c) => {
                    const active = selectedCircleId === c.circleId;
                    return (
                      <Pressable
                        key={c.circleId}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? theme.dropsChipBorderActive : theme.dropsChipBorder,
                            backgroundColor: active ? theme.dropsChipBgActive : theme.dropsChipBg,
                          },
                        ]}
                        onPress={() => {
                          navSelectionHaptic();
                          setSelectedCircleId(active ? null : c.circleId);
                          bumpCircleInterest(c.circleId, 5);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={isZh ? `圈子 ${c.title}` : `Circle ${c.title}`}
                      >
                        <Text style={[styles.chipText, { color: active ? theme.dropsChipTextActive : theme.dropsChipText }]}>
                          {c.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </WebMotionDiv>
          ) : showTopRow ? (
            <View style={styles.motionFloating}>
              <View
                style={[
                  styles.topicSection,
                  {
                    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.6)' : 'rgba(255, 255, 255, 0.82)',
                    borderColor: theme.dropsChipBorder,
                  },
                ]}
              >
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sharedRow} style={styles.tabsScroll}>
                  {TABS.map((tab) => {
                    const active = tab.id === feedMode;
                    return (
                      <Pressable
                        key={tab.id}
                        style={({ pressed }) => [
                          styles.tabChip,
                          {
                            borderColor: active ? theme.dropsChipBorderActive : theme.dropsChipBorder,
                            backgroundColor: active ? theme.dropsChipBgActive : theme.dropsChipBg,
                            opacity: pressed ? 0.85 : 1,
                          },
                        ]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${tab.label} feed`}
                        onPress={() => {
                          navSelectionHaptic();
                          setMode(tab.id);
                        }}
                      >
                        <Text style={[styles.tabChipText, { color: active ? theme.dropsChipTextActive : theme.dropsChipText }]}>
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          ) : null}
          <FlatList
        data={filteredListData}
        keyExtractor={(row, i) => `${row.type}-${row.type === 'post' ? row.item.id : row.item.circleId}-${i}`}
        onRefresh={() => void refresh({ pull: true })}
        refreshing={refreshing}
        onEndReachedThreshold={0.5}
        onEndReached={() => void onLoadMore()}
        onScroll={onFeedScroll}
        scrollEventThrottle={16}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        contentContainerStyle={[styles.wrap, { paddingHorizontal: 16 }]}
        ListHeaderComponent={error ? <Text style={[styles.error, { color: theme.dropsErrorText, backgroundColor: theme.dropsErrorBg }]}>{error}</Text> : null}
        renderItem={({ item }) =>
          item.type === 'post' ? (
            <DropCard
              item={item.item}
              viewerUserId={userId}
              viewerDisplayName={viewerDisplayName}
              viewerAvatarUrl={viewerAvatarUrl}
              isMediaActive={visiblePostId === item.item.id}
              onLike={async (postId) => {
                if (!userId) return;
                const liked = await toggleDropLikeApi(userId, postId);
                const likedPost = items.find((p) => p.id === postId);
                if (liked) bumpCircleInterest(likedPost?.circleId ?? null, 2);
                setItems((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
                      : p
                  )
                );
              }}
              onSave={async (postId) => {
                if (!userId) return;
                const saved = await toggleDropSaveApi(userId, postId);
                setItems((prev) => prev.map((p) => (p.id === postId ? { ...p, savedByMe: saved } : p)));
                if (saved) {
                  Alert.alert(
                    isZh ? '已保存动态' : 'Drop saved',
                    isZh ? '已添加到已保存动态。' : 'Added to Saved Drops.',
                    [
                      { text: isZh ? '关闭' : 'Close', style: 'cancel' },
                      {
                        text: isZh ? '查看已保存' : 'View saved',
                        onPress: () => {
                          if (Platform.OS === 'web' && typeof window !== 'undefined') {
                            window.history.pushState({}, '', SAVED_DROPS_PATH);
                            window.dispatchEvent(new PopStateEvent('popstate'));
                          }
                        },
                      },
                    ]
                  );
                }
              }}
              onFollowRequest={async (authorUserId) => {
                if (!userId) return false;
                const row = items.find((p) => p.authorUserId === authorUserId);
                const nextCircled = !(row?.authorCircledByMe ?? row?.authorFollowedByMe);
                return setCircleCreatorApi(userId, authorUserId, nextCircled);
              }}
              onFollowChange={(authorUserId, following) => {
                setItems((prev) =>
                  prev.map((p) =>
                    p.authorUserId === authorUserId
                      ? { ...p, authorFollowedByMe: following, authorCircledByMe: following }
                      : p
                  )
                );
              }}
              onOpenReplies={(post) => setRepliesPost(post)}
              onCommentPosted={(postId) => {
                setItems((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, replyCount: p.replyCount + 1 } : p))
                );
              }}
              onEdit={async (postId, currentText) => {
                if (!userId) return;
                if (Platform.OS !== 'web' || typeof window === 'undefined') {
                  Alert.alert(isZh ? '暂不支持' : 'Not supported yet', isZh ? '当前平台请使用网页版编辑动态。' : 'Please edit this post from web for now.');
                  return;
                }
                const nextText = window.prompt(isZh ? '编辑动态内容' : 'Edit your drop', currentText || '');
                if (nextText == null) return;
                const trimmed = nextText.trim();
                if (!trimmed) {
                  window.alert(isZh ? '无法保存：内容不能为空。' : 'Unable to save: post text cannot be empty.');
                  return;
                }
                try {
                  await editDropApi(userId, postId, trimmed);
                  setItems((prev) =>
                    prev.map((p) => (p.id === postId ? { ...p, text: trimmed, originalText: trimmed } : p))
                  );
                } catch (e) {
                  const msg = e instanceof Error ? e.message : String(e);
                  window.alert(`${isZh ? '编辑失败' : 'Edit failed'}\n\n${msg}`);
                }
              }}
              onDelete={(postId) => {
                if (!userId) return;
                // react-native-web Alert.alert is a no-op; use browser dialogs on web.
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const ok = window.confirm(
                    isZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?'
                  );
                  if (!ok) return;
                  void (async () => {
                    try {
                      await deleteDropApi(userId, postId);
                      setItems((prev) => prev.filter((p) => p.id !== postId));
                    } catch (e) {
                      const msg = e instanceof Error ? e.message : String(e);
                      window.alert(`${isZh ? '删除失败' : 'Delete failed'}\n\n${msg}`);
                    }
                  })();
                  return;
                }
                Alert.alert(
                  isZh ? '删除动态' : 'Delete post',
                  isZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?',
                  [
                    { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                    {
                      text: isZh ? '删除' : 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        void (async () => {
                          try {
                            await deleteDropApi(userId, postId);
                            setItems((prev) => prev.filter((p) => p.id !== postId));
                          } catch (e) {
                            Alert.alert(isZh ? '删除失败' : 'Delete failed', e instanceof Error ? e.message : String(e));
                          }
                        })();
                      },
                    },
                  ]
                );
              }}
              onJoinCircle={async (postId, circleId) => {
                if (!userId) return;
                await joinCircleFromDropApi(userId, postId, circleId);
                Alert.alert(isZh ? '已加入' : 'Joined', isZh ? '你已从动态加入该圈子。' : 'You joined this Circle from Drops.');
              }}
              onTranslate={async (_postId, text) => {
                if (!userId) return;
                const out = await translateText(userId, text, 'en');
                setTranslationPanel({
                  originalText: text,
                  translatedText: out.translatedText,
                  languageLabel: isZh ? '中文' : 'English',
                });
              }}
              onOpenCreator={(authorUserId) => setCreatorProfileUserId(authorUserId)}
            />
          ) : (
            <SuggestedCircleCard
              item={item.item}
              onJoin={async (circleId) => {
                if (!userId) return;
                await joinCircleApi(userId, circleId);
                setSuggestedCircles((prev) =>
                  prev.map((c) => (c.circleId === circleId ? { ...c, isMember: true } : c))
                );
                Alert.alert(isZh ? '已加入' : 'Joined', isZh ? '已通过推荐加入圈子。' : 'Circle joined from recommendation.');
              }}
            />
          )
        }
        ListEmptyComponent={
          loading && !error ? (
            <View style={styles.emptyBusy}>
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={[styles.emptyBusyText, { color: theme.textMuted }]}>{isZh ? '正在加载你的动态…' : 'Loading your feed…'}</Text>
            </View>
          ) : !loading && !error && filteredListData.length === 0 ? (
            <View style={styles.emptyWrap} accessibilityRole="text">
              <Text style={[styles.emptyTitle, { color: theme.text }]}>{isZh ? '这里还没有内容' : 'Nothing here yet'}</Text>
              <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
                {searchNeedle
                  ? isZh
                    ? '没有匹配的结果，试试更短关键词或切换到“动态/用户”。'
                    : 'No matching results. Try a shorter keyword or switch between Drops and Users.'
                  : isZh
                    ? '下拉刷新、切换标签页，或点击加号与圈子分享内容。'
                    : 'Pull down to refresh, switch tabs, or tap the plus button to share something with your Circle.'}
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          loadingMore ? (
            <Text style={[styles.loadingMore, { color: theme.dropsLoadingMore }]}>{isZh ? '正在加载更多动态…' : 'Loading more drops…'}</Text>
          ) : null
        }
          />
      </View>

      {!advancedOpen ? (
        <Pressable
          style={[styles.fab, { backgroundColor: theme.accent }]}
          accessibilityRole="button"
          accessibilityLabel={isZh ? '创建动态：单击快速发布，双击高级编辑' : 'Create drop: single tap quick, double tap advanced'}
          onPress={() => {
            uiImpactLight();
            if (tapTimerRef.current) {
              clearTimeout(tapTimerRef.current);
              tapTimerRef.current = null;
              if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== DROPS_NEW_PATH) {
                window.history.pushState({}, '', DROPS_NEW_PATH);
              }
              setAdvancedOpen(true);
              setQuickComposerOpen(false);
              return;
            }
            tapTimerRef.current = setTimeout(() => {
              tapTimerRef.current = null;
              setQuickComposerOpen(true);
            }, 220);
          }}
        >
          <Plus size={24} color={theme.accentFg} strokeWidth={2.8} />
        </Pressable>
      ) : null}

      <QuickDropComposer
        visible={quickComposerOpen}
        onClose={() => setQuickComposerOpen(false)}
        onSubmit={async ({ text, imageUrls, videoUrl }) => {
          setQuickComposerOpen(false);
          if (!userId) {
            Alert.alert(isZh ? '无法发布' : 'Unable to post', isZh ? '请先登录 Circle 再发布动态。' : 'Please sign in to Circle before posting.');
            return;
          }
          try {
            await createDropApi(userId, {
              text,
              imageUrl: imageUrls?.[0],
              imageUrls,
              videoUrl,
              visibility: 'circle',
              circleId: composeTargets[0]?.circleId || null,
              postType: videoUrl
                ? 'video'
                : imageUrls?.length && imageUrls.length > 1
                  ? 'carousel'
                  : imageUrls?.length
                    ? 'image'
                    : 'text',
            });
            await refresh();
          } catch (e) {
            Alert.alert(isZh ? '发布失败' : 'Post failed', e instanceof Error ? e.message : String(e));
          }
        }}
      />
      <AdvancedDropEditor
        visible={advancedOpen}
        onBack={() => {
          setAdvancedOpen(false);
          if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== '/drops') {
            window.history.pushState({}, '', '/drops');
          }
        }}
        onSubmit={async (payload) => {
          setAdvancedOpen(false);
          if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== '/drops') {
            window.history.pushState({}, '', '/drops');
          }
          if (!userId) {
            Alert.alert(isZh ? '无法发布' : 'Unable to post', isZh ? '请先登录 Circle 再发布动态。' : 'Please sign in to Circle before posting.');
            return;
          }
          try {
            await createDropApi(userId, {
              text: payload.text,
              imageUrl: payload.imageUrls?.[0],
              imageUrls: payload.imageUrls,
              videoUrl: payload.videoUrl,
              visibility: 'circle',
              circleId: composeTargets[0]?.circleId || null,
              postType: (payload.postType as DropPostType | undefined) || 'text',
              payload: payload.payload,
            });
            await refresh();
          } catch (e) {
            Alert.alert(isZh ? '发布失败' : 'Post failed', e instanceof Error ? e.message : String(e));
          }
        }}
      />

      <Modal visible={!!repliesPost} animationType="slide" onRequestClose={() => setRepliesPost(null)}>
        {repliesPost && userId ? (
          <RepliesScreen
            postId={repliesPost.id}
            targetUsername={repliesPost.authorName.replace(/\s+/g, '_').toLowerCase()}
            userId={userId}
            viewerAvatarUrl={viewerAvatarUrl}
            viewerDisplayName={viewerDisplayName}
            onClose={() => setRepliesPost(null)}
            onReplied={() => {
              setItems((prev) =>
                prev.map((p) => (p.id === repliesPost.id ? { ...p, replyCount: p.replyCount + 1 } : p))
              );
            }}
          />
        ) : null}
      </Modal>
      <TranslationPanel
        visible={!!translationPanel}
        originalText={translationPanel?.originalText || ''}
        translatedText={translationPanel?.translatedText || ''}
        languageLabel={translationPanel?.languageLabel || (isZh ? '中文' : 'English')}
        onClose={() => setTranslationPanel(null)}
      />
      <UserProfileModal
        visible={!!creatorProfileUserId}
        sessionUserId={userId}
        targetUserId={creatorProfileUserId}
        darkMode={isDark}
        onClose={() => setCreatorProfileUserId(null)}
      />
      <Modal visible={searchOpen} animationType="slide" onRequestClose={() => setSearchOpen(false)}>
        <View style={[styles.searchModalRoot, { backgroundColor: dropsSurfaceBg }]}>
          <View style={[styles.searchModalTop, { borderBottomColor: theme.inputBorder }]}>
            <Text style={[styles.searchModalTitle, { color: theme.text }]}>{isZh ? '搜索动态' : 'Search Drops'}</Text>
            <Pressable
              onPress={() => setSearchOpen(false)}
              style={({ pressed }) => [styles.searchModalClose, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={isZh ? '关闭搜索' : 'Close search'}
            >
              <X size={18} color={theme.textMuted} strokeWidth={2.6} />
            </Pressable>
          </View>
          <View style={styles.searchModalBody}>
            <View
              style={[
                styles.searchModalInputWrap,
                { backgroundColor: '#FFFFFF', borderColor: 'rgba(15, 23, 42, 0.2)' },
              ]}
            >
              <Search size={16} color={theme.accent} strokeWidth={2.4} />
              <TextInput
                value={searchDraft}
                onChangeText={setSearchDraft}
                autoFocus
                onSubmitEditing={() => {
                  submitSearchTerm(searchDraft);
                  setSearchOpen(false);
                }}
                placeholder={searchScope === 'drops' ? (isZh ? '搜索动态…' : 'Search drops...') : isZh ? '搜索用户…' : 'Search users...'}
                placeholderTextColor={theme.placeholder}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                style={[styles.headerSearchInput, { color: theme.text }]}
              />
            </View>
            <View style={styles.searchScopeRow}>
              <Pressable
                onPress={() => setSearchScope('drops')}
                style={[
                  styles.searchScopeBtn,
                  {
                    backgroundColor: searchScope === 'drops' ? theme.accent : theme.inputBg,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isZh ? '搜索动态内容' : 'Search drops content'}
              >
                <Text style={{ color: searchScope === 'drops' ? theme.accentFg : theme.text, fontWeight: '700' }}>
                  {isZh ? '动态' : 'Drops'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setSearchScope('users')}
                style={[
                  styles.searchScopeBtn,
                  {
                    backgroundColor: searchScope === 'users' ? theme.accent : theme.inputBg,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isZh ? '搜索用户' : 'Search users'}
              >
                <Text style={{ color: searchScope === 'users' ? theme.accentFg : theme.text, fontWeight: '700' }}>
                  {isZh ? '用户' : 'Users'}
                </Text>
              </Pressable>
            </View>
            <View style={styles.searchHistoryHead}>
              <Text style={[styles.searchHistoryTitle, { color: theme.text }]}>
                {isZh ? '最近搜索' : 'Recent searches'}
              </Text>
              {searchHistory.length ? (
                <Pressable
                  onPress={() => saveSearchHistory([])}
                  style={({ pressed }) => [pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={isZh ? '清空搜索历史' : 'Clear search history'}
                >
                  <Text style={[styles.searchHistoryClear, { color: theme.accent }]}>
                    {isZh ? '清空' : 'Clear'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.searchHistoryWrap}>
              {searchHistory.length ? (
                searchHistory.map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => {
                      submitSearchTerm(term);
                      setSearchOpen(false);
                    }}
                    style={[
                      styles.searchHistoryChip,
                      { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
                    ]}
                  >
                    <Text style={[styles.searchHistoryChipText, { color: theme.text }]} numberOfLines={1}>
                      {term}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={[styles.searchHistoryEmpty, { color: theme.textMuted }]}>
                  {isZh ? '还没有搜索记录。' : 'No search history yet.'}
                </Text>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listWrap: { flex: 1, position: 'relative' },
  /** Puts the feed (and its floating topic strip) under the header while the circle filter is open. */
  listWrapBehindMenu: {
    zIndex: 0,
    ...Platform.select({
      web: { isolation: 'isolate' as 'isolate' },
    }),
  },
  editorHeader: {
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editorBackBtn: {
    minWidth: 72,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  editorBackText: { fontSize: 14, fontWeight: '700' },
  editorTitle: { fontSize: 16, fontWeight: '800' },
  editorHeaderSpacer: { minWidth: 72 },
  wrap: { paddingTop: 62, paddingBottom: 120, flexGrow: 1 },
  fab: {
    position: 'absolute',
    right: 18,
    bottom: 24,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 80,
    ...Platform.select({
      web: { boxShadow: '0 12px 24px rgba(2, 6, 23, 0.25)' },
      ios: { boxShadow: '0 8px 18px rgba(2, 6, 23, 0.2)' },
      default: { elevation: 7 },
    }),
  },
  activeFilterBadge: {
    maxWidth: 180,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeFilterBadgeText: { fontSize: 11, fontWeight: '800' },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSearchWrap: {
    flex: 1,
    minHeight: 42,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 10,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  headerSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerInlineControls: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerSearchInline: {
    minWidth: 120,
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: 420,
  },
  headerFilterCorner: {
    marginLeft: 'auto',
  },
  headerSearchInput: {
    flex: 1,
    minWidth: 84,
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 0,
  },
  headerSearchClearBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSearchFilterBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** `position: 'relative'` so the filter dropdown anchors here; z-index handled by `dropsHeaderStack`. */
  headerBody: { gap: 8, position: 'relative' },
  /** `position: 'relative'` anchors absolutely positioned children; raise z-index only while the filter is open. */
  dropsHeaderStack: {
    position: 'relative',
  },
  dropsHeaderStackMenuOpen: {
    zIndex: 2000,
    ...Platform.select({
      web: { isolation: 'isolate' as 'isolate' },
      default: { elevation: 24 },
    }),
  },
  uploadBarWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  uploadBarHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  uploadLabel: { fontSize: 12, fontWeight: '700', flex: 1 },
  uploadPct: { fontSize: 12, fontWeight: '900' },
  uploadTrack: { width: '100%', height: 6, borderRadius: 999, overflow: 'hidden' },
  uploadFill: { height: '100%', borderRadius: 999 },
  uploadMeta: { fontSize: 11, fontWeight: '600' },
  uploadHistoryWrap: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  uploadHistoryItem: { gap: 4 },
  uploadHistoryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  uploadHistoryStatus: { fontSize: 11, fontWeight: '900', minWidth: 42 },
  uploadHistoryLabel: { flex: 1, fontSize: 12, fontWeight: '600' },
  uploadHistoryPct: { fontSize: 11, fontWeight: '700' },
  uploadHistoryExpanded: { gap: 6, paddingLeft: 50, paddingRight: 2, paddingBottom: 2 },
  uploadHistoryMessage: { fontSize: 11, fontWeight: '500' },
  uploadRetryBtn: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  uploadRetryText: { fontSize: 11, fontWeight: '800' },
  motionFloating: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 6,
    alignSelf: 'flex-start',
    overflow: 'hidden',
    zIndex: 20,
  },
  searchScopeRow: { flexDirection: 'row', gap: 8 },
  searchScopeBtn: {
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  searchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  topicSection: {
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    alignSelf: 'flex-start',
    ...Platform.select({
      web: { boxShadow: '0 10px 24px rgba(2, 6, 23, 0.14)' },
      ios: { boxShadow: '0 8px 18px rgba(2, 6, 23, 0.12)' },
      default: { elevation: 4 },
    }),
  },
  tabsScroll: {},
  sharedRow: { flexDirection: 'row', gap: 8, paddingRight: 8, alignItems: 'center' },
  filterMenu: {
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 50,
    width: 300,
    maxWidth: '96%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    ...Platform.select({
      web: { boxShadow: '0 12px 32px rgba(2, 6, 23, 0.12)' },
      ios: {
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
      },
      default: { elevation: 10 },
    }),
  },
  filterMenuHeading: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  filterMenuSub: { fontSize: 12, fontWeight: '500', lineHeight: 17 },
  filterListScroll: { maxHeight: 220, marginTop: 2 },
  filterRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
    gap: 10,
  },
  filterRowLabel: { flex: 1, fontSize: 14, fontWeight: '600' },
  filterRowMark: { fontSize: 15, fontWeight: '700', width: 22, textAlign: 'center' },
  filterRowMarkSpacer: { width: 22 },
  circleSearchInput: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    minHeight: 40,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  tabChip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  tabChipText: { fontSize: 12, fontWeight: '700' },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontWeight: '700', fontSize: 12 },
  error: { borderRadius: 7, padding: 10, marginBottom: 10 },
  loadingMore: { textAlign: 'center', paddingVertical: 14, fontWeight: '700' },
  emptyBusy: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  emptyBusyText: { fontSize: 14, fontWeight: '600' },
  emptyWrap: { paddingHorizontal: 12, paddingVertical: 32, alignItems: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  emptyBody: { fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 20 },
  searchModalRoot: { flex: 1 },
  searchModalTop: {
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchModalTitle: { fontSize: 20, fontWeight: '800' },
  searchModalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchModalBody: { padding: 16, gap: 12 },
  searchModalInputWrap: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchHistoryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  searchHistoryTitle: { fontSize: 14, fontWeight: '800' },
  searchHistoryClear: { fontSize: 13, fontWeight: '700' },
  searchHistoryWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  searchHistoryChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  searchHistoryChipText: { fontSize: 13, fontWeight: '600' },
  searchHistoryEmpty: { fontSize: 13, fontWeight: '500' },
});
