import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Search, Plus } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatListRow } from '../../components/ChatListRow';
import ChatRowActionsSheet from '../../components/chats/ChatRowActionsSheet';
import DiscoverUsersScreen from '../../components/chats/DiscoverUsersScreen';
import FindUserByIdModal from '../../components/chats/FindUserByIdModal';
import { SearchHeader } from '../../components/SearchHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
import {
  discoverCirclesApi,
  leaveCircleApi,
  listPrivateDmChatsApi,
  type DiscoverCircle,
  type PrivateDmChat,
} from '../../lib/circleSpacesApi';
import { ensureSession } from '../../lib/circleSession';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  keyFor,
  sortChatRowsByPins,
  useChatListPreferencesStore,
  type ChatRowKind,
} from '../../hooks/useChatListPreferencesStore';
import { useNotificationStore } from '../../hooks/useNotificationStore';

type Props = {
  onOpenChat: (targetId: string) => void;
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

export default function ChatsScreen({ onOpenChat }: Props) {
  const { theme } = useShellTheme();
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
          setError(e instanceof Error ? e.message : String(e));
          setLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadData]);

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
            subtitle: `${c.memberCount} members`,
            timestampLabel: relativeTime(c.lastActivityAt),
            avatarUrl: c.iconUrl,
            avatarGender: 'other',
            lastActivityAt: c.lastActivityAt,
            leaveCircleTarget: c.slug || c.circleId,
          }))
        : filteredPrivate.map((dm) => ({
            id: `dm:${dm.peerUserId}`,
            kind: 'private' as const,
            title: dm.peerDisplayName,
            subtitle: dm.lastMessageText?.trim() || 'No messages yet',
            timestampLabel: relativeTime(dm.lastActivityAt),
            avatarUrl: dm.peerAvatarUrl,
            avatarGender: dm.peerGender,
            lastActivityAt: dm.lastActivityAt,
            leaveCircleTarget: '',
          }));
    const notHidden = base.filter((r) => !hidden[keyFor(r.kind, r.id)]);
    return sortChatRowsByPins(notHidden, pinOrder);
  }, [segment, filteredCircles, filteredPrivate, hidden, pinOrder]);

  /** Hug bottom nav: small gap above the tab strip (nav sits outside this screen). */
  const fabBottom = 10 + Math.max(insets.bottom, 4);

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
        />
      ) : null}
      {!showDiscoverUsers ? (
        <>
      <SearchHeader
        title="Circle"
        value={query}
        onChange={setQuery}
        placeholder="Search conversations"
        rightActionIcon={Search}
        rightActionLabel="Find private circles"
        onRightActionPress={() => {
          if (segment !== 'private') setSegment('private');
          setShowDiscoverUsers(true);
        }}
      />
      <View style={styles.segmentWrap}>
        <SegmentTabs
          value={segment}
          onChange={setSegment}
          options={[
            { key: 'circles', label: 'Circles' },
            { key: 'private', label: 'Private chats' },
          ]}
        />
      </View>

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
                ? 'No chats match your search.'
                : segment === 'circles'
                  ? 'No joined circles yet. Join from Explore.'
                  : 'No private conversations yet.'}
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
              />
            )}
            contentContainerStyle={[styles.listContent, { backgroundColor: theme.listRowBg }]}
            showsVerticalScrollIndicator={false}
          />
        ) : null}
      </Animated.View>

      <Pressable
        onPress={() => {
          if (segment !== 'private') setSegment('private');
          setFindUserOpen(true);
        }}
        style={({ pressed }) => [
          styles.fab,
          {
            bottom: fabBottom,
            backgroundColor: theme.accent,
            opacity: pressed ? 0.92 : 1,
            shadowColor: theme.mode === 'dark' ? '#000' : '#0f172a',
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel="New chat"
      >
        <Plus size={26} color={theme.accentFg} strokeWidth={2.6} />
      </Pressable>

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
          Alert.alert('Leave circle', `Leave “${row.title}”? You can rejoin from Explore.`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Leave',
              style: 'destructive',
              onPress: () => {
                void (async () => {
                  try {
                    await leaveCircleApi(sessionUserId, row.leaveCircleTarget);
                    await loadData();
                  } catch (e) {
                    Alert.alert(
                      'Could not leave',
                      e instanceof Error ? e.message : 'Please try again.'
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
          Alert.alert('Remove chat', `Remove “${row.title}” from this list?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Remove',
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
  fab: {
    position: 'absolute',
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  segmentWrap: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8 },
  listWrap: { flex: 1 },
  listContent: {
    paddingBottom: 120,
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
