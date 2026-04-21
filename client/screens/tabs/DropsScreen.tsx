import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, StyleSheet, Text, View, type ViewToken } from 'react-native';
import { Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppScreenHeader } from '../../components/AppScreenHeader';
import CreateDropModal from '../../components/drops/CreateDropModal';
import DropCard from '../../components/drops/DropCard';
import DropsTabs from '../../components/drops/DropsTabs';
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
  redropApi,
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

const TOPICS = ['AI', 'Music', 'Gaming', 'Study', 'Funny', 'News'];

type ListRow =
  | { type: 'post'; item: DropPost }
  | { type: 'suggested'; item: SuggestedCircle };

export default function DropsScreen() {
  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const insets = useSafeAreaInsets();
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
  const [composerOpen, setComposerOpen] = useState(false);
  const [suggestedCircles, setSuggestedCircles] = useState<SuggestedCircle[]>([]);
  const [composeTargets, setComposeTargets] = useState<Array<{ circleId: string; title: string }>>([]);
  const [translationPanel, setTranslationPanel] = useState<{
    originalText: string;
    translatedText: string;
    languageLabel: string;
  } | null>(null);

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
      if (row?.item?.type === 'post') setVisiblePostId(row.item.item.id);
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
        const feed = await fetchDropsFeed(userId, { mode: feedMode, topic: topicFilter, limit: 20 });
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
    [feedMode, topic, userId, t]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
      });
      setItems((prev) => [...prev, ...out.items]);
      setNextCursor(out.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [feedMode, loadingMore, loading, nextCursor, topic, userId]);

  const listData = useMemo(() => {
    const merged: ListRow[] = [];
    items.forEach((it, idx) => {
      merged.push({ type: 'post', item: it });
      if (idx === 2 && suggestedCircles[0]) merged.push({ type: 'suggested', item: suggestedCircles[0] });
      if (idx === 7 && suggestedCircles[1]) merged.push({ type: 'suggested', item: suggestedCircles[1] });
    });
    return merged;
  }, [items, suggestedCircles]);

  const isDark = theme.mode === 'dark';
  const composeCornerWellBg = isDark ? 'rgba(34, 158, 217, 0.22)' : 'rgba(34, 158, 217, 0.14)';
  const composeCornerWellBorder = isDark ? 'rgba(34, 158, 217, 0.45)' : 'rgba(34, 158, 217, 0.32)';
  const composeCornerBottom = 14 + Math.max(insets.bottom, 4);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <AppScreenHeader title={isZh ? '动态' : 'Drops'} />
      <View style={styles.listWrap}>
      <FlatList
        data={listData}
        keyExtractor={(row, i) => `${row.type}-${row.type === 'post' ? row.item.id : row.item.circleId}-${i}`}
        onRefresh={() => void refresh({ pull: true })}
        refreshing={refreshing}
        onEndReachedThreshold={0.5}
        onEndReached={() => void onLoadMore()}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        contentContainerStyle={[styles.wrap, { paddingHorizontal: 16 }]}
        ListHeaderComponent={
          <View style={styles.listHeaderPad}>
            <DropsTabs mode={feedMode} onChange={setMode} />
            {feedMode === 'for_you' ? (
              <View style={styles.topicSection}>
                <Text style={[styles.topicLabel, { color: theme.textMuted }]}>{isZh ? '话题' : 'Topics'}</Text>
                <View style={styles.chipsRow}>
                  {TOPICS.map((t) => {
                    const active = topic === t;
                    return (
                      <Pressable
                        key={t}
                        style={[
                          styles.chip,
                          {
                            borderColor: active ? theme.dropsChipBorderActive : theme.dropsChipBorder,
                            backgroundColor: active ? theme.dropsChipBgActive : theme.dropsChipBg,
                          },
                        ]}
                        onPress={() => {
                          navSelectionHaptic();
                          setTopic(active ? null : t);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={isZh ? `话题 ${t}` : `Topic ${t}`}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: active ? theme.dropsChipTextActive : theme.dropsChipText },
                          ]}
                        >
                          {t}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {error ? (
              <Text style={[styles.error, { color: theme.dropsErrorText, backgroundColor: theme.dropsErrorBg }]}>
                {error}
              </Text>
            ) : null}
          </View>
        }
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
              onRedrop={async (postId) => {
                if (!userId) return;
                await redropApi(userId, postId);
                setItems((prev) => prev.map((p) => (p.id === postId ? { ...p, redropCount: p.redropCount + 1 } : p)));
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
          ) : !loading && !error && items.length === 0 ? (
            <View style={styles.emptyWrap} accessibilityRole="text">
              <Text style={[styles.emptyTitle, { color: theme.text }]}>{isZh ? '这里还没有内容' : 'Nothing here yet'}</Text>
              <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
                {isZh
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

      <Pressable
        onPress={() => {
          uiImpactLight();
          setComposerOpen(true);
        }}
        style={({ pressed }) => [
          styles.listCornerBtn,
          {
            bottom: composeCornerBottom,
            backgroundColor: composeCornerWellBg,
            borderColor: composeCornerWellBorder,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={isZh ? '创建新动态' : 'Create a new drop'}
      >
        <Plus size={22} color={theme.accent} strokeWidth={2.4} />
      </Pressable>
      </View>

      <CreateDropModal
        visible={composerOpen}
        circles={composeTargets}
        onClose={() => setComposerOpen(false)}
        onSubmit={async (payload) => {
          if (!userId) return;
          await createDropApi(userId, {
            text: payload.text,
            imageUrl: payload.imageUrl,
            imageUrls: payload.imageUrls,
            videoUrl: payload.videoUrl,
            videoDurationMs: payload.videoDurationMs,
            circleId: payload.circleId,
            visibility: payload.visibility,
            postType: payload.postType as DropPostType | undefined,
            payload: payload.payload,
          });
          await refresh();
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
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listWrap: { flex: 1, position: 'relative' },
  wrap: { paddingTop: 16, paddingBottom: 180, flexGrow: 1 },
  listHeaderPad: { paddingBottom: 4 },
  listCornerBtn: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  topicSection: { marginTop: 8, marginBottom: 4 },
  topicLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontWeight: '700', fontSize: 12 },
  error: { borderRadius: 10, padding: 10, marginBottom: 10 },
  loadingMore: { textAlign: 'center', paddingVertical: 14, fontWeight: '700' },
  emptyBusy: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  emptyBusyText: { fontSize: 14, fontWeight: '600' },
  emptyWrap: { paddingHorizontal: 12, paddingVertical: 32, alignItems: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  emptyBody: { fontSize: 14, fontWeight: '500', textAlign: 'center', lineHeight: 20 },
});
