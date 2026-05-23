import { ChevronLeft } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewToken,
} from 'react-native';

import DropCard from '../drops/DropCard';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { fetchUserProfileDropsApi } from '../../lib/circleSpacesApi';
import {
  joinCircleFromDropApi,
  mapDropPost,
  setCircleCreatorApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropPost,
} from '../../lib/dropsApi';
import { spacing } from '../../src/shared/theme/tokens';
import ProfileFeedEmptyState from './ProfileFeedEmptyState';
import { youPageBackground } from './youPageColors';

const PREVIEW_LIMIT = 72;

function asDropRow(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function labelFor(t: (key: string) => string, key: string, fallback: string): string {
  const v = t(key);
  return v !== key ? v : fallback;
}

type Props = {
  userId: string;
  viewerDisplayName: string;
  viewerAvatarUrl: string | null;
  /** When set, scroll the feed to this post after load. */
  initialDropId?: string | null;
  /** Reuse drops already loaded on the You tab. */
  items?: DropPost[];
  onClose: () => void;
  onItemsChange?: (items: DropPost[]) => void;
  onDeleteDrop: (postId: string) => void;
  listPaddingBottom: number;
  topChrome?: React.ReactElement | null;
};

export default function UserDropsFeedPreview({
  userId,
  viewerDisplayName,
  viewerAvatarUrl,
  initialDropId = null,
  items: itemsProp,
  onClose,
  onItemsChange,
  onDeleteDrop,
  listPaddingBottom,
  topChrome,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const pageBg = youPageBackground(theme.mode);
  const listRef = useRef<FlatList<DropPost>>(null);
  const [items, setItems] = useState<DropPost[]>(itemsProp ?? []);
  const [loading, setLoading] = useState(!itemsProp?.length);
  const [error, setError] = useState<string | null>(null);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const didScrollRef = useRef(false);

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const top = viewableItems.find((v) => v.isViewable && v.item && typeof v.item === 'object');
    const post = top?.item as DropPost | undefined;
    setVisiblePostId(post?.id ?? null);
  }).current;

  const patchItems = useCallback(
    (updater: (prev: DropPost[]) => DropPost[]) => {
      setItems((prev) => {
        const next = updater(prev);
        onItemsChange?.(next);
        return next;
      });
    },
    [onItemsChange]
  );

  const load = useCallback(async () => {
    if (itemsProp && itemsProp.length > 0) {
      setItems(itemsProp);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const raw = await fetchUserProfileDropsApi(userId, userId, PREVIEW_LIMIT);
      const next = raw.map((row) => mapDropPost(asDropRow(row))).filter((p) => Boolean(p.id));
      setItems(next);
      onItemsChange?.(next);
    } catch (e) {
      setItems([]);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [userId, itemsProp, onItemsChange]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (itemsProp) setItems(itemsProp);
  }, [itemsProp]);

  useEffect(() => {
    didScrollRef.current = false;
  }, [initialDropId]);

  useEffect(() => {
    if (loading || !initialDropId || didScrollRef.current || items.length === 0) return;
    const index = items.findIndex((p) => p.id === initialDropId);
    if (index < 0) return;
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0.12 });
      didScrollRef.current = true;
    }, 80);
    return () => clearTimeout(timer);
  }, [initialDropId, items, loading]);

  const headerTitle = labelFor(t, 'profile.previewDropsFeedTitle', 'Review drops preview');
  const backLabel = labelFor(t, 'profile.previewDropsFeedBack', 'Back to your library');

  const listHeader = useMemo(
    () => (
      <>
        {topChrome ?? null}
        <View style={[styles.intro, { borderBottomColor: theme.borderSubtle }]}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            style={({ pressed }) => [styles.backRow, pressed && { opacity: 0.75 }]}
          >
            <ChevronLeft size={20} color={theme.accent} strokeWidth={2.2} />
            <Text style={[styles.backLabel, { color: theme.accent }]}>{backLabel}</Text>
          </Pressable>
          <Text style={[styles.introTitle, { color: theme.text }]}>{headerTitle}</Text>
        </View>
      </>
    ),
    [topChrome, onClose, backLabel, headerTitle, theme]
  );

  return (
    <View style={[styles.root, { backgroundColor: pageBg }]}>
      {loading && items.length === 0 ? (
        <View style={styles.flex}>
          {listHeader}
          <View style={styles.center}>
            <ActivityIndicator color={theme.accent} size="large" />
          </View>
        </View>
      ) : error ? (
        <View style={styles.flex}>
          {listHeader}
          <View style={styles.center}>
            <Text style={[styles.errorText, { color: theme.textMuted }]}>{error}</Text>
            <Pressable onPress={() => void load()} style={({ pressed }) => [{ opacity: pressed ? 0.8 : 1 }]}>
              <Text style={{ color: theme.accent, fontWeight: '700', marginTop: 12 }}>Try again</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.id}
          style={[styles.list, { backgroundColor: pageBg }]}
          renderItem={({ item }) => (
            <DropCard
              item={item}
              viewerUserId={userId}
              viewerDisplayName={viewerDisplayName}
              viewerAvatarUrl={viewerAvatarUrl}
              isMediaActive={visiblePostId === item.id}
              onLike={async (postId) => {
                const liked = await toggleDropLikeApi(userId, postId);
                patchItems((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
                      : p
                  )
                );
              }}
              onSave={async (postId) => {
                const saved = await toggleDropSaveApi(userId, postId);
                patchItems((prev) => prev.map((p) => (p.id === postId ? { ...p, savedByMe: saved } : p)));
              }}
              onEdit={() => {}}
              onDelete={onDeleteDrop}
              onJoinCircle={async (postId, circleId) => {
                await joinCircleFromDropApi(userId, postId, circleId);
              }}
              onTranslate={() => {}}
              onFollowRequest={async (authorUserId) => {
                const row = items.find((p) => p.authorUserId === authorUserId);
                const nextCircled = !(row?.authorCircledByMe ?? row?.authorFollowedByMe);
                return setCircleCreatorApi(userId, authorUserId, nextCircled);
              }}
              onFollowChange={(authorUserId, following) => {
                patchItems((prev) =>
                  prev.map((p) =>
                    p.authorUserId === authorUserId
                      ? { ...p, authorFollowedByMe: following, authorCircledByMe: following }
                      : p
                  )
                );
              }}
              onCommentPosted={(postId) => {
                patchItems((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, replyCount: p.replyCount + 1 } : p))
                );
              }}
            />
          )}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: listPaddingBottom },
            items.length === 0 && styles.listContentEmpty,
          ]}
          showsVerticalScrollIndicator={false}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableItemsChanged}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({
              offset: Math.max(0, info.averageItemLength * info.index),
              animated: false,
            });
          }}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <ProfileFeedEmptyState
              title={labelFor(t, 'drops.empty.title', 'Nothing here yet')}
              message={labelFor(
                t,
                'profile.previewDropsFeedEmpty',
                'Post from the Drops tab and it will show up here.'
              )}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  list: { flex: 1 },
  intro: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginBottom: spacing.sm,
    paddingVertical: 4,
  },
  backLabel: { fontSize: 14, fontWeight: '700' },
  introTitle: { fontSize: 18, fontWeight: '800', letterSpacing: -0.35 },
  listContent: { paddingTop: 4 },
  listContentEmpty: { flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, minHeight: 160 },
  errorText: { textAlign: 'center', fontSize: 14, lineHeight: 20 },
});
