import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Lock, Search } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatListRow } from '../../components/ChatListRow';
import ChatRowActionsSheet from '../../components/chats/ChatRowActionsSheet';
import ChatAvatarQuickActionsModal from '../../components/chats/ChatAvatarQuickActionsModal';
import DiscoverUsersScreen from '../../components/chats/DiscoverUsersScreen';
import FindUserByIdModal from '../../components/chats/FindUserByIdModal';
import { SearchHeader } from '../../components/SearchHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import {
  discoverCirclesApi,
  leaveCircleApi,
  listPrivateDmChatsApi,
  type DiscoverCircle,
  type PrivateDmChat,
} from '../../lib/circleSpacesApi';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { ensureSession } from '../../lib/circleSession';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import {
  keyFor,
  sortChatRowsByPins,
  useChatListPreferencesStore,
  type ChatRowKind,
} from '../../hooks/useChatListPreferencesStore';
import { useNotificationStore } from '../../hooks/useNotificationStore';

type Props = {
  onOpenChat: (targetId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  /** Opens in-app explainer for “end-to-end encrypted” (Chats footer link). */
  onOpenE2eeInfo?: () => void;
};

type RowItem = {
  id: string;
  kind: ChatRowKind;
  title: string;
  subtitle: string;
  timestampLabel?: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  lastActivityAt: number;
  /** Circle slug or id for `leaveCircleApi`. */
  leaveCircleTarget: string;
};

export default function ChatsScreen({
  onOpenChat,
  onOpenCircleInfo,
  onOpenUserProfile,
  onOpenReportUser,
  onOpenE2eeInfo,
}: Props) {
  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const insets = useSafeAreaInsets();
  const [joinedCircles, setJoinedCircles] = useState<DiscoverCircle[]>([]);
  const [privateChats, setPrivateChats] = useState<PrivateDmChat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  /** First tab = community circles; second tab = private DMs (swapped from earlier layout). */
  const [segment, setSegment] = useState<'circles' | 'private'>('circles');
  const [findUserOpen, setFindUserOpen] = useState(false);
  const [showDiscoverUsers, setShowDiscoverUsers] = useState(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [actionRow, setActionRow] = useState<RowItem | null>(null);
  const [avatarActionRow, setAvatarActionRow] = useState<RowItem | null>(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const pinOrder = useChatListPreferencesStore((s) => s.pinOrder);
  const hidden = useChatListPreferencesStore((s) => s.hidden);
  const togglePin = useChatListPreferencesStore((s) => s.togglePin);
  const toggleMute = useChatListPreferencesStore((s) => s.toggleMute);
  const hideChat = useChatListPreferencesStore((s) => s.hideChat);
  const isPinned = useChatListPreferencesStore((s) => s.isPinned);
  const isMuted = useChatListPreferencesStore((s) => s.isMuted);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const s = await ensureSession();
    setSessionUserId(s.userId);
    const [circles, dms] = await Promise.all([
      discoverCirclesApi(s.userId, { limit: 60 }),
      listPrivateDmChatsApi(s.userId, { limit: 60 }),
    ]);
    setJoinedCircles(circles.filter((c) => c.isMember));
    setPrivateChats(dms);
    setLoading(false);
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        await loadData();
      } catch (e) {
        if (alive) {
          setError(humanizeCircleFetchError(e, t));
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadData, t]);

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 0.93, duration: 80, useNativeDriver: true }).start(() => {
      Animated.timing(fadeAnim, { toValue: 1, duration: 140, useNativeDriver: true }).start();
    });
  }, [fadeAnim, segment]);

  const filteredPrivate = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? privateChats.filter((c) => c.peerDisplayName.toLowerCase().includes(q))
      : privateChats;
    return [...rows].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [privateChats, query]);

  const filteredCircles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? joinedCircles.filter((c) => c.title.toLowerCase().includes(q))
      : joinedCircles;
    return [...rows].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [joinedCircles, query]);

  useEffect(() => {
    if (loading) return;
    const { replaceUnreadFromLists } = useNotificationStore.getState();
    if (joinedCircles.length === 0 && privateChats.length === 0) {
      replaceUnreadFromLists([], []);
      return;
    }
    replaceUnreadFromLists(joinedCircles, privateChats);
  }, [loading, joinedCircles, privateChats]);

  const visibleRows: RowItem[] = useMemo(() => {
    const base: RowItem[] =
      segment === 'circles'
        ? filteredCircles.map((c) => ({
            id: c.slug || c.circleId,
            kind: 'circle' as const,
            title: c.title,
            subtitle: isZh ? `${c.memberCount} 位成员` : `${c.memberCount} members`,
            timestampLabel: relativeTime(c.lastActivityAt),
            avatarUrl: resolveCircleAvatarUrl({
              iconUrl: c.iconUrl,
              bannerUrl: c.bannerUrl,
              title: c.title,
              slug: c.slug,
              rulesText: c.rulesText,
            }),
            avatarGender: 'other',
            lastActivityAt: c.lastActivityAt,
            leaveCircleTarget: c.slug || c.circleId,
          }))
        : filteredPrivate.map((dm) => ({
            id: `dm:${dm.peerUserId}`,
            kind: 'private' as const,
            title: dm.peerDisplayName,
            subtitle: dm.lastMessageText?.trim() || (isZh ? '暂无消息' : 'No messages yet'),
            timestampLabel: relativeTime(dm.lastActivityAt),
            avatarUrl: dm.peerAvatarUrl,
            avatarGender: dm.peerGender,
            lastActivityAt: dm.lastActivityAt,
            leaveCircleTarget: '',
          }));
    const notHidden = base.filter((r) => !hidden[keyFor(r.kind, r.id)]);
    return sortChatRowsByPins(notHidden, pinOrder);
  }, [segment, filteredCircles, filteredPrivate, hidden, pinOrder]);

  const isDark = theme.mode === 'dark';
  const findCornerWellBg = isDark ? 'rgba(34, 158, 217, 0.22)' : 'rgba(34, 158, 217, 0.14)';
  const findCornerWellBorder = isDark ? 'rgba(34, 158, 217, 0.45)' : 'rgba(34, 158, 217, 0.32)';
  const findCornerBottom = 14 + Math.max(insets.bottom, 4);

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      {showDiscoverUsers ? (
        <DiscoverUsersScreen
          userId={sessionUserId}
          onBack={() => setShowDiscoverUsers(false)}
          onOpenedDm={(peerUserId) => {
            setShowDiscoverUsers(false);
            onOpenChat(`dm:${peerUserId}`);
          }}
          onNewChat={() => {
            setShowDiscoverUsers(false);
            setFindUserOpen(true);
          }}
        />
      ) : null}
      {!showDiscoverUsers ? (
        <>
      <SearchHeader
        title="Circle"
        value={query}
        onChange={setQuery}
        placeholder={isZh ? '搜索会话' : 'Search conversations'}
        brandChrome
        showCamera={false}
        topRowEnd={
          <SegmentTabs
            variant="brand"
            value={segment}
            onChange={setSegment}
            options={[
              { key: 'circles', label: isZh ? '圈子' : 'Circles' },
              { key: 'private', label: isZh ? '私聊' : 'Private' },
            ]}
          />
        }
      />

      <Animated.View style={[styles.listWrap, { opacity: fadeAnim }]}>
        {error ? (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            ]}
          >
            <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View style={[styles.skeletonWrap, { backgroundColor: theme.listRowBg }]}>
            {[0, 1, 2, 3, 4].map((k) => (
              <View
                key={k}
                style={[styles.skeletonRow, { borderBottomColor: theme.listRowBorder }]}
              >
                <View style={[styles.skeletonAvatar, { backgroundColor: theme.skeletonLine }]} />
                <View style={styles.skeletonMid}>
                  <View style={[styles.skeletonLineLg, { backgroundColor: theme.skeletonLine }]} />
                  <View style={[styles.skeletonLineSm, { backgroundColor: theme.skeletonLine2 }]} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {!loading && visibleRows.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: theme.emptyBg, borderColor: theme.emptyBorder },
            ]}
          >
            <Text style={[styles.emptyText, { color: theme.emptyText }]}>
              {query.trim()
                ? isZh ? '没有匹配的聊天。' : 'No chats match your search.'
                : segment === 'circles'
                  ? isZh ? '还没有加入任何圈子。去发现页加入。' : 'No joined circles yet. Join from Explore.'
                  : isZh ? '还没有私聊会话。' : 'No private conversations yet.'}
            </Text>
          </View>
        ) : null}

        {!loading ? (
          <FlatList
            data={visibleRows}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <ChatListRow
                id={item.id}
                title={item.title}
                subtitle={item.subtitle}
                avatarUrl={item.avatarUrl}
                avatarGender={item.avatarGender}
                timestampLabel={item.timestampLabel}
                isPinned={isPinned(item.kind, item.id)}
                isMuted={isMuted(item.kind, item.id)}
                onPress={(target) => onOpenChat(target)}
                onRequestActions={() => setActionRow(item)}
                onAvatarPress={(target) => {
                  if (!target.startsWith('dm:')) return;
                  setAvatarActionRow(item);
                }}
              />
            )}
            ListFooterComponent={
              <View style={styles.listFooter}>
                <Lock size={14} color={theme.textMuted} strokeWidth={2.2} />
                <View style={styles.listFooterTextRow}>
                  {onOpenE2eeInfo ? (
                    <>
                      <Pressable
                        onPress={onOpenE2eeInfo}
                        accessibilityRole="link"
                        accessibilityLabel={isZh ? '了解端到端加密' : 'Learn about end-to-end encryption'}
                        style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
                      >
                        <Text style={[styles.listFooterLink, { color: theme.accent }]}>{isZh ? '端到端加密' : 'End-to-end encrypted'}</Text>
                      </Pressable>
                      <Text style={[styles.listFooterText, { color: theme.textMuted }]}>
                        {isZh ? ' 由 Ghosts 提供' : ' by Ghosts'}
                      </Text>
                    </>
                  ) : (
                    <Text style={[styles.listFooterText, { color: theme.textMuted }]}>
                      {isZh ? '端到端加密 · 由 Ghosts 提供' : 'End-to-end encrypted by Ghosts'}
                    </Text>
                  )}
                </View>
              </View>
            }
            contentContainerStyle={[styles.listContent, { backgroundColor: theme.listRowBg }]}
            showsVerticalScrollIndicator={false}
          />
        ) : null}

        {!loading ? (
          <Pressable
            onPress={() => {
              if (segment !== 'private') setSegment('private');
              setShowDiscoverUsers(true);
            }}
            style={({ pressed }) => [
              styles.listCornerBtn,
              {
                bottom: findCornerBottom,
                backgroundColor: findCornerWellBg,
                borderColor: findCornerWellBorder,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={isZh ? '查找私聊圈子' : 'Find private circles'}
          >
            <Search size={20} color={theme.accent} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </Animated.View>

      <FindUserByIdModal
        visible={findUserOpen}
        onClose={() => setFindUserOpen(false)}
        userId={sessionUserId}
        onOpenedDm={(peerUserId) => {
          setFindUserOpen(false);
          onOpenChat(`dm:${peerUserId}`);
        }}
      />

      <ChatRowActionsSheet
        visible={actionRow != null}
        title={actionRow?.title ?? ''}
        kind={actionRow?.kind ?? 'circle'}
        isPinned={actionRow ? isPinned(actionRow.kind, actionRow.id) : false}
        isMuted={actionRow ? isMuted(actionRow.kind, actionRow.id) : false}
        onCircleInfo={
          actionRow?.kind === 'circle' && onOpenCircleInfo
            ? () => onOpenCircleInfo(actionRow.leaveCircleTarget)
            : undefined
        }
        onClose={() => setActionRow(null)}
        onTogglePin={() => {
          if (!actionRow) return;
          togglePin(actionRow.kind, actionRow.id);
        }}
        onToggleMute={() => {
          if (!actionRow) return;
          toggleMute(actionRow.kind, actionRow.id);
        }}
        onCircleLeave={() => {
          const row = actionRow;
          setActionRow(null);
          if (!row || row.kind !== 'circle' || !sessionUserId) return;
          Alert.alert(isZh ? '退出圈子' : 'Leave circle', isZh ? `退出“${row.title}”？你可以在发现页重新加入。` : `Leave “${row.title}”? You can rejoin from Explore.`, [
            { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
            {
              text: isZh ? '退出' : 'Leave',
              style: 'destructive',
              onPress: () => {
                void (async () => {
                  try {
                    await leaveCircleApi(sessionUserId, row.leaveCircleTarget);
                    await loadData();
                  } catch (e) {
                    Alert.alert(
                      isZh ? '退出失败' : 'Could not leave',
                      e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
                    );
                  }
                })();
              },
            },
          ]);
        }}
        onPrivateRemove={() => {
          const row = actionRow;
          setActionRow(null);
          if (!row || row.kind !== 'private') return;
          Alert.alert(isZh ? '移除聊天' : 'Remove chat', isZh ? `从列表中移除“${row.title}”？` : `Remove “${row.title}” from this list?`, [
            { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
            {
              text: isZh ? '移除' : 'Remove',
              style: 'destructive',
              onPress: () => {
                hideChat('private', row.id);
                const peer = row.id.startsWith('dm:') ? row.id.slice(3) : '';
                if (peer) useNotificationStore.getState().setUnreadCount(peer, 'private', 0);
              },
            },
          ]);
        }}
      />
      <ChatAvatarQuickActionsModal
        visible={avatarActionRow != null}
        title={avatarActionRow?.title ?? ''}
        avatarUrl={avatarActionRow?.avatarUrl}
        avatarGender={avatarActionRow?.avatarGender}
        onClose={() => setAvatarActionRow(null)}
        onMessage={() => {
          const row = avatarActionRow;
          setAvatarActionRow(null);
          if (!row) return;
          onOpenChat(row.id);
        }}
        onReport={() => {
          const row = avatarActionRow;
          setAvatarActionRow(null);
          if (!row || !onOpenReportUser || !row.id.startsWith('dm:')) return;
          onOpenReportUser(row.id.slice(3));
        }}
        onInfo={() => {
          const row = avatarActionRow;
          setAvatarActionRow(null);
          if (!row || !onOpenUserProfile || !row.id.startsWith('dm:')) return;
          onOpenUserProfile(row.id.slice(3));
        }}
      />
        </>
      ) : null}
    </View>
  );
}

function relativeTime(epochMs: number): string {
  if (!epochMs) return '';
  const delta = Date.now() - epochMs;
  if (delta < 60_000) return 'now';
  if (delta < 3_600_000) return `${Math.max(1, Math.floor(delta / 60_000))}m`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)}h`;
  const d = new Date(epochMs);
  const m = d.getMinutes().toString().padStart(2, '0');
  return `${d.getHours()}:${m}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  listWrap: { flex: 1, position: 'relative' },
  listCornerBtn: {
    position: 'absolute',
    right: 16,
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
  },
  listContent: {
    paddingBottom: 104,
  },
  listFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 6,
    flexWrap: 'wrap',
  },
  listFooterTextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 1,
  },
  listFooterText: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  listFooterLink: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.15,
    textDecorationLine: 'underline',
  },
  skeletonWrap: { paddingTop: 4 },
  skeletonRow: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  skeletonAvatar: { width: 52, height: 52, borderRadius: 26 },
  skeletonMid: { flex: 1, gap: 8 },
  skeletonLineLg: { width: '52%', height: 12, borderRadius: 999 },
  skeletonLineSm: { width: '36%', height: 10, borderRadius: 999 },
  emptyBox: {
    marginTop: 12,
    marginHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  emptyText: { fontWeight: '600' },
  errorBox: {
    marginTop: 8,
    marginBottom: 6,
    marginHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  errorText: { fontWeight: '700' },
});
