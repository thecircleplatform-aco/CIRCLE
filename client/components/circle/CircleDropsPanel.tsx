import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MessageCircle, Plus } from 'lucide-react-native';

import DropCard from '../drops/DropCard';
import DropComposerScreen from '../drops/DropComposerScreen';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { ensureSession } from '../../lib/circleSession';
import {
  deleteDropApi,
  editDropApi,
  fetchDropsFeed,
  joinCircleFromDropApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropPost,
} from '../../lib/dropsApi';

type Props = {
  circleId: string;
  circleSlug: string;
  circleTitle: string;
  isMember?: boolean;
  viewerIsAdmin?: boolean;
  onOpenChat?: () => void;
  embedded?: boolean;
};

export function CircleDropsPanel({
  circleId,
  circleSlug,
  circleTitle,
  isMember = false,
  viewerIsAdmin = false,
  onOpenChat,
  embedded = true,
}: Props) {
  const { theme } = useShellTheme();
  const [userId, setUserId] = useState<string | null>(null);
  const [viewerDisplayName, setViewerDisplayName] = useState('');
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [items, setItems] = useState<DropPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);

  const canPost = isMember || viewerIsAdmin;

  const load = useCallback(async () => {
    if (!circleId) return;
    setError(null);
    try {
      const s = await ensureSession();
      setUserId(s.userId);
      setViewerDisplayName(s.displayName || 'Circle member');
      setViewerAvatarUrl(s.avatarUrl ?? null);
      const feed = await fetchDropsFeed(s.userId, { circleId, limit: 30 });
      setItems(feed.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load drops.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [circleId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load();
  }, [load]);

  const header = useMemo(
    () => (
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, { color: theme.text }]}>{circleTitle} Drops</Text>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Circle drops and updates — chat with members anytime.
          </Text>
        </View>
        <View style={styles.headerActions}>
          {onOpenChat ? (
            <Pressable
              onPress={onOpenChat}
              style={({ pressed }) => [
                styles.iconBtn,
                { borderColor: theme.border, backgroundColor: theme.surface },
                pressed && { opacity: 0.88 },
              ]}
            >
              <MessageCircle size={18} color={theme.accent} strokeWidth={2.2} />
              <Text style={[styles.iconBtnLabel, { color: theme.text }]}>Chat</Text>
            </Pressable>
          ) : null}
          {canPost ? (
            <Pressable
              onPress={() => setComposerOpen(true)}
              style={({ pressed }) => [
                styles.primaryBtn,
                { backgroundColor: theme.accent, opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <Plus size={18} color={theme.accentFg} strokeWidth={2.4} />
              <Text style={[styles.primaryBtnLabel, { color: theme.accentFg }]}>Drop</Text>
            </Pressable>
          ) : null}
        </View>
        {viewerIsAdmin ? (
          <Text style={[styles.adminHint, { color: theme.accent }]}>
            Admin — your drops show with an official circle badge.
          </Text>
        ) : null}
      </View>
    ),
    [canPost, circleTitle, onOpenChat, theme, viewerIsAdmin]
  );

  if (loading && !items.length) {
    return (
      <View style={styles.centered}>
        {header}
        <ActivityIndicator color={theme.accent} />
      </View>
    );
  }

  return (
    <View style={embedded ? styles.embedded : styles.full}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>No drops yet</Text>
            <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
              {canPost
                ? 'Be the first to share something with this Circle.'
                : 'Join this Circle to see drops and chat with members.'}
            </Text>
          </View>
        }
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
        renderItem={({ item }) => (
          <DropCard
            item={item}
            viewerUserId={userId}
            viewerDisplayName={viewerDisplayName}
            viewerAvatarUrl={viewerAvatarUrl}
            isMediaActive={visiblePostId === item.id}
            feedVariant="classic"
            feedSpacing="default"
            onLike={(postId) => {
              if (!userId) return;
              void toggleDropLikeApi(userId, postId).then((liked) => {
                setItems((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
                      : p
                  )
                );
              });
            }}
            onSave={(postId) => {
              if (!userId) return;
              void toggleDropSaveApi(userId, postId).then((saved) => {
                setItems((prev) => prev.map((p) => (p.id === postId ? { ...p, savedByMe: saved } : p)));
              });
            }}
            onEdit={(postId, text) => {
              if (!userId) return;
              void editDropApi(userId, postId, text).then(() => {
                setItems((prev) => prev.map((p) => (p.id === postId ? { ...p, text } : p)));
              });
            }}
            onDelete={(postId) => {
              if (!userId) return;
              void deleteDropApi(userId, postId).then(() => {
                setItems((prev) => prev.filter((p) => p.id !== postId));
              });
            }}
            onJoinCircle={(postId, joinCircleId) => {
              if (!userId) return;
              void joinCircleFromDropApi(userId, postId, joinCircleId);
            }}
            onTranslate={() => {}}
            onFollowChange={() => {}}
            onFollowRequest={async () => false}
            onCommentPosted={(postId) => {
              setItems((prev) =>
                prev.map((p) => (p.id === postId ? { ...p, replyCount: p.replyCount + 1 } : p))
              );
            }}
          />
        )}
        onViewableItemsChanged={({ viewableItems }) => {
          const first = viewableItems.find((v) => v.isViewable)?.item as DropPost | undefined;
          setVisiblePostId(first?.id ?? null);
        }}
        viewabilityConfig={{ itemVisiblePercentThreshold: 55 }}
        contentContainerStyle={styles.listPad}
      />
      {error ? (
        <Text style={[styles.error, { color: '#e53935' }]}>{error}</Text>
      ) : null}
      {composerOpen && userId ? (
        <DropComposerScreen
          visible={composerOpen}
          onClose={() => setComposerOpen(false)}
          userId={userId}
          defaultCircleId={circleId}
          circles={[{ circleId, title: circleTitle }]}
          adminShare={viewerIsAdmin}
          onPosted={() => {
            setComposerOpen(false);
            void load();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  embedded: { minHeight: 320 },
  full: { flex: 1 },
  listPad: { paddingBottom: 24 },
  header: { paddingHorizontal: 4, paddingBottom: 12, gap: 10 },
  headerCopy: { gap: 4 },
  title: { fontSize: 18, fontWeight: '800' },
  sub: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  iconBtnLabel: { fontSize: 13, fontWeight: '700' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  primaryBtnLabel: { fontSize: 13, fontWeight: '800' },
  adminHint: { fontSize: 12, fontWeight: '700' },
  centered: { paddingVertical: 24, alignItems: 'center', gap: 12 },
  empty: { paddingHorizontal: 8, paddingVertical: 28, gap: 6, alignItems: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyBody: { fontSize: 13, lineHeight: 18, textAlign: 'center', fontWeight: '500' },
  error: { textAlign: 'center', fontSize: 12, fontWeight: '600', padding: 8 },
});
