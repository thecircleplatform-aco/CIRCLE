import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View, type ViewToken } from 'react-native';
import CreateDropModal from '../../components/drops/CreateDropModal';
import DropCard from '../../components/drops/DropCard';
import DropsTabs from '../../components/drops/DropsTabs';
import SuggestedCircleCard from '../../components/drops/SuggestedCircleCard';
import { TranslationPanel } from '../../components/TranslationPanel';
import { ensureSession } from '../../lib/circleSession';
import { discoverCirclesApi, joinCircleApi } from '../../lib/circleSpacesApi';
import {
  createDropApi,
  fetchDropsFeed,
  fetchSuggestedCirclesApi,
  joinCircleFromDropApi,
  redropApi,
  toggleDropFollowApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropFeedMode,
  type DropPost,
  type SuggestedCircle,
} from '../../lib/dropsApi';
import { translateText } from '../../lib/translateApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const TOPICS = ['AI', 'Music', 'Gaming', 'Study', 'Funny', 'News'];

type ListRow =
  | { type: 'post'; item: DropPost }
  | { type: 'suggested'; item: SuggestedCircle };

export default function DropsScreen() {
  const { theme } = useShellTheme();
  const [userId, setUserId] = useState<string | null>(null);
  const [viewerDisplayName, setViewerDisplayName] = useState('');
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const [mode, setMode] = useState<DropFeedMode>('for_you');
  const [topic, setTopic] = useState<string | null>(null);
  const [items, setItems] = useState<DropPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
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
        setViewerDisplayName(s.displayName || 'Circle user');
        setViewerAvatarUrl(s.avatarUrl ?? null);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<ListRow>[] }) => {
      const row = viewableItems.find((v) => v.isViewable && v.item?.type === 'post');
      if (row?.item?.type === 'post') setVisiblePostId(row.item.item.id);
      else if (!viewableItems.some((v) => v.isViewable)) setVisiblePostId(null);
    },
    []
  );

  const refresh = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [feed, circles, suggestions] = await Promise.all([
        fetchDropsFeed(userId, { mode, topic: topic?.toLowerCase() || undefined, limit: 20 }),
        discoverCirclesApi(userId, { limit: 24 }),
        fetchSuggestedCirclesApi(userId, 4),
      ]);
      setItems(feed.items);
      setNextCursor(feed.nextCursor);
      setComposeTargets(circles.map((c) => ({ circleId: c.circleId, title: c.title })));
      setSuggestedCircles(suggestions);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [mode, topic, userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const onLoadMore = useCallback(async () => {
    if (!userId || !nextCursor || loadingMore || loading) return;
    setLoadingMore(true);
    try {
      const out = await fetchDropsFeed(userId, {
        mode,
        topic: topic?.toLowerCase() || undefined,
        cursor: nextCursor,
        limit: 20,
      });
      setItems((prev) => [...prev, ...out.items]);
      setNextCursor(out.nextCursor);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, loading, mode, nextCursor, topic, userId]);

  const listData = useMemo(() => {
    const merged: ListRow[] = [];
    items.forEach((it, idx) => {
      merged.push({ type: 'post', item: it });
      if (idx === 2 && suggestedCircles[0]) merged.push({ type: 'suggested', item: suggestedCircles[0] });
      if (idx === 7 && suggestedCircles[1]) merged.push({ type: 'suggested', item: suggestedCircles[1] });
    });
    return merged;
  }, [items, suggestedCircles]);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <FlatList
        data={listData}
        keyExtractor={(row, i) => `${row.type}-${row.type === 'post' ? row.item.id : row.item.circleId}-${i}`}
        onRefresh={() => void refresh()}
        refreshing={loading}
        onEndReachedThreshold={0.5}
        onEndReached={() => void onLoadMore()}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        contentContainerStyle={styles.wrap}
        ListHeaderComponent={
          <View style={styles.listHeaderPad}>
            <View style={styles.headerRow}>
              <Text style={[styles.title, { color: theme.text }]}>Drops</Text>
              <Pressable
                style={[styles.composeBtn, { backgroundColor: theme.accent }]}
                onPress={() => setComposerOpen(true)}
              >
                <Text style={[styles.composeBtnText, { color: theme.accentFg }]}>Create</Text>
              </Pressable>
            </View>
            <DropsTabs mode={mode} onChange={setMode} />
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
                    onPress={() => setTopic(active ? null : t)}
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
                return toggleDropFollowApi(userId, authorUserId);
              }}
              onFollowChange={(authorUserId, following) => {
                setItems((prev) =>
                  prev.map((p) => (p.authorUserId === authorUserId ? { ...p, authorFollowedByMe: following } : p))
                );
              }}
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
                Alert.alert('Joined', 'You joined this Circle from Drops.');
              }}
              onTranslate={async (_postId, text) => {
                if (!userId) return;
                const out = await translateText(userId, text, 'en');
                setTranslationPanel({
                  originalText: text,
                  translatedText: out.translatedText,
                  languageLabel: 'English',
                });
              }}
            />
          ) : (
            <View style={styles.suggestedPad}>
            <SuggestedCircleCard
              item={item.item}
              onJoin={async (circleId) => {
                if (!userId) return;
                await joinCircleApi(userId, circleId);
                setSuggestedCircles((prev) =>
                  prev.map((c) => (c.circleId === circleId ? { ...c, isMember: true } : c))
                );
                Alert.alert('Joined', 'Circle joined from recommendation.');
              }}
            />
            </View>
          )
        }
        ListFooterComponent={
          loadingMore ? (
            <Text style={[styles.loadingMore, { color: theme.dropsLoadingMore }]}>Loading more drops…</Text>
          ) : null
        }
      />

      <CreateDropModal
        visible={composerOpen}
        circles={composeTargets}
        onClose={() => setComposerOpen(false)}
        onSubmit={async (payload) => {
          if (!userId) return;
          await createDropApi(userId, {
            text: payload.text,
            imageUrl: payload.imageUrl,
            videoUrl: payload.videoUrl,
            circleId: payload.circleId,
            visibility: payload.visibility,
          });
          await refresh();
        }}
      />
      <TranslationPanel
        visible={!!translationPanel}
        originalText={translationPanel?.originalText || ''}
        translatedText={translationPanel?.translatedText || ''}
        languageLabel={translationPanel?.languageLabel || 'English'}
        onClose={() => setTranslationPanel(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  wrap: { paddingTop: 16, paddingBottom: 120, paddingHorizontal: 0 },
  suggestedPad: { paddingHorizontal: 16 },
  listHeaderPad: { paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 30, fontWeight: '900', flex: 1 },
  composeBtn: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  composeBtnText: { fontWeight: '800', fontSize: 12 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  chipText: { fontWeight: '700', fontSize: 12 },
  error: { borderRadius: 10, padding: 10, marginBottom: 10 },
  loadingMore: { textAlign: 'center', paddingVertical: 14, fontWeight: '700' },
});
