import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, Lock, Search, Users } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatListRow } from '../../components/ChatListRow';
import ChatRowActionsSheet from '../../components/chats/ChatRowActionsSheet';
import ChatAvatarQuickActionsModal from '../../components/chats/ChatAvatarQuickActionsModal';
import CreateGroupModal from '../../components/chats/CreateGroupModal';
import DiscoverUsersScreen from '../../components/chats/DiscoverUsersScreen';
import FindUserByIdModal from '../../components/chats/FindUserByIdModal';
import { SearchHeader } from '../../components/SearchHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import {
  blockUserApi,
  discoverCirclesApi,
  hideDmFromListApi,
  leaveCircleApi,
  leaveUserGroupApi,
  listPrivateDmChatsApi,
  listUserGroupsApi,
  type DiscoverCircle,
  type PrivateDmChat,
  type UserGroupListItem,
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
import { useAuthStore } from '../../hooks/useAuthStore';
import { setActiveTab } from '../../hooks/useNavigationStore';
import { avatarStyleForGender } from '../../lib/userGender';
import {
  CHATS_LIST_PATH_CIRCLES,
  chatsListPath,
  parseChatsListPath,
} from '../../lib/chatRoute';

type Props = {
  /** Web: current `location.pathname` from the shell so list segment tracks URL and history. */
  webPathname?: string;
  onOpenChat: (targetId: string) => void;
  onOpenCircleInfo?: (circleSlug: string) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  /** Opens in-app explainer (Chats footer “Private & protected / Ghosts” link). */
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
  /** When `kind === 'group'`, chat UUID for leave API. */
  groupChatId?: string;
};

function isSupportDmRowId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('dm:support:');
}

/** Peer user id for a normal DM list row (`dm:<uuid>`), or null for support / invalid. */
function readDmPeerId(rowId: string): string | null {
  if (typeof rowId !== 'string' || !rowId.startsWith('dm:')) return null;
  const rest = rowId.slice(3);
  if (!rest || rest.startsWith('support:')) return null;
  return rest;
}

export default function ChatsScreen({
  webPathname,
  onOpenChat,
  onOpenCircleInfo,
  onOpenUserProfile,
  onOpenReportUser,
  onOpenE2eeInfo,
}: Props) {
  const { theme } = useShellTheme();
  const { session } = useAuthStore();
  const headerAvatarUri = useMemo(
    () => resolveAbsoluteCircleMediaUrl(session?.avatarUrl ?? null),
    [session?.avatarUrl]
  );
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const insets = useSafeAreaInsets();
  const [joinedCircles, setJoinedCircles] = useState<DiscoverCircle[]>([]);
  const [userGroups, setUserGroups] = useState<UserGroupListItem[]>([]);
  const [privateChats, setPrivateChats] = useState<PrivateDmChat[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  /** First tab = community circles; second tab = private DMs (swapped from earlier layout). */
  const [segment, setSegment] = useState<'circles' | 'private'>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return 'circles';
    const parsed = parseChatsListPath(window.location.pathname);
    return parsed === 'private' ? 'private' : 'circles';
  });
  const [findUserOpen, setFindUserOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showDiscoverUsers, setShowDiscoverUsers] = useState(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [actionRow, setActionRow] = useState<RowItem | null>(null);
  const [avatarActionRow, setAvatarActionRow] = useState<RowItem | null>(null);
  const [headerAvatarFailed, setHeaderAvatarFailed] = useState(false);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const findFabScale = useRef(new Animated.Value(1)).current;

  const pinOrder = useChatListPreferencesStore((s) => s.pinOrder);
  const hidden = useChatListPreferencesStore((s) => s.hidden);
  const togglePin = useChatListPreferencesStore((s) => s.togglePin);
  const toggleMute = useChatListPreferencesStore((s) => s.toggleMute);
  const hideChat = useChatListPreferencesStore((s) => s.hideChat);
  const archivedMap = useChatListPreferencesStore((s) => s.archived);
  const toggleArchive = useChatListPreferencesStore((s) => s.toggleArchive);
  const isArchived = useChatListPreferencesStore((s) => s.isArchived);
  const isPinned = useChatListPreferencesStore((s) => s.isPinned);
  const isMuted = useChatListPreferencesStore((s) => s.isMuted);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const s = await ensureSession();
    setSessionUserId(s.userId);
    const settled = await Promise.allSettled([
      discoverCirclesApi(s.userId, { limit: 60 }),
      listUserGroupsApi(s.userId, { limit: 40 }),
      listPrivateDmChatsApi(s.userId, { limit: 60 }),
    ]);
    const failures: string[] = [];
    const circles = settled[0].status === 'fulfilled' ? settled[0].value : [];
    const groups = settled[1].status === 'fulfilled' ? settled[1].value : [];
    const dms = settled[2].status === 'fulfilled' ? settled[2].value : [];
    for (const r of settled) {
      if (r.status === 'rejected') failures.push(humanizeCircleFetchError(r.reason, t));
    }
    setJoinedCircles(circles.filter((c) => c.isMember));
    setUserGroups(groups);
    setPrivateChats(dms);
    if (failures.length === settled.length) {
      setError(failures[0] ?? "Couldn't load chats.");
    }
    setLoading(false);
  }, [t]);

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

  useEffect(() => {
    setHeaderAvatarFailed(false);
  }, [headerAvatarUri]);

  useEffect(() => {
    setShowArchived(false);
  }, [segment]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const raw = webPathname ?? window.location.pathname;
    const path = raw.replace(/\/$/, '') || '/';
    if (path === '/chats') {
      window.history.replaceState({}, '', CHATS_LIST_PATH_CIRCLES);
      return;
    }
    if (path.startsWith('/chats/')) {
      const rest = path.slice('/chats/'.length);
      if (rest && rest !== 'circles' && rest !== 'personal') {
        window.history.replaceState({}, '', CHATS_LIST_PATH_CIRCLES);
        return;
      }
    }
    const parsed = parseChatsListPath(raw);
    if (parsed != null) {
      setSegment(parsed === 'private' ? 'private' : 'circles');
    }
  }, [webPathname]);

  const onChatsSegmentChange = useCallback((next: 'circles' | 'private') => {
    setSegment(next);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const nextPath = chatsListPath(next);
      if (window.location.pathname.replace(/\/$/, '') !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
    }
  }, []);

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

  const filteredUserGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q ? userGroups.filter((g) => g.title.toLowerCase().includes(q)) : userGroups;
    return [...rows].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [userGroups, query]);

  useEffect(() => {
    if (loading) return;
    const { replaceUnreadFromLists } = useNotificationStore.getState();
    if (joinedCircles.length === 0 && privateChats.length === 0 && userGroups.length === 0) {
      replaceUnreadFromLists([], [], []);
      return;
    }
    replaceUnreadFromLists(joinedCircles, privateChats, userGroups);
  }, [loading, joinedCircles, privateChats, userGroups]);

  const mergedCircleAndGroupRows: RowItem[] = useMemo(() => {
    const circleRows: RowItem[] = filteredCircles.map((c) => ({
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
    }));
    const groupRows: RowItem[] = filteredUserGroups.map((g) => ({
      id: `group:${g.chatId}`,
      kind: 'group' as const,
      title: g.title,
      subtitle:
        (g.lastMessageText?.trim()
          ? g.lastMessageText.trim().slice(0, 80)
          : isZh
            ? `${g.memberCount} 位成员`
            : `${g.memberCount} members`) + (isZh ? ' · 群组' : ' · Group'),
      timestampLabel: relativeTime(g.lastActivityAt),
      avatarUrl: null,
      avatarGender: 'other',
      lastActivityAt: g.lastActivityAt,
      leaveCircleTarget: '',
      groupChatId: g.chatId,
    }));
    return [...circleRows, ...groupRows].sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [filteredCircles, filteredUserGroups, isZh]);

  const personalRows: RowItem[] = useMemo(
    () =>
      filteredPrivate.map((dm) => ({
        id: `dm:${dm.peerUserId}`,
        kind: 'private' as const,
        title: dm.peerDisplayName,
        subtitle: dm.lastMessageText?.trim() || (isZh ? '暂无消息' : 'No messages yet'),
        timestampLabel: relativeTime(dm.lastActivityAt),
        avatarUrl: dm.peerAvatarUrl,
        avatarGender: dm.peerGender,
        lastActivityAt: dm.lastActivityAt,
        leaveCircleTarget: '',
      })),
    [filteredPrivate, isZh]
  );

  const visibleRows: RowItem[] = useMemo(() => {
    const base = segment === 'circles' ? mergedCircleAndGroupRows : personalRows;
    const archPred = (r: RowItem) => isArchived(r.kind, r.id);
    const filtered = showArchived
      ? base.filter((r) => (isSupportDmRowId(r.id) ? false : archPred(r)))
      : base.filter((r) => (isSupportDmRowId(r.id) ? true : !archPred(r)));
    const notHidden = filtered.filter((r) => (isSupportDmRowId(r.id) ? true : !hidden[keyFor(r.kind, r.id)]));
    return sortChatRowsByPins(notHidden, pinOrder);
  }, [
    segment,
    mergedCircleAndGroupRows,
    personalRows,
    hidden,
    pinOrder,
    showArchived,
    archivedMap,
  ]);

  const visibleRowsRef = useRef(visibleRows);
  visibleRowsRef.current = visibleRows;

  const onRequestRowActions = useCallback((rowId: string) => {
    const row = visibleRowsRef.current.find((r) => r.id === rowId);
    if (row) setActionRow(row);
  }, []);

  const onAvatarPressRow = useCallback((rowId: string) => {
    if (!rowId.startsWith('dm:')) return;
    const row = visibleRowsRef.current.find((r) => r.id === rowId);
    if (row) setAvatarActionRow(row);
  }, []);

  const archivedCount = useMemo(() => {
    const base = segment === 'circles' ? mergedCircleAndGroupRows : personalRows;
    return base.filter((r) => isArchived(r.kind, r.id)).length;
  }, [segment, mergedCircleAndGroupRows, personalRows, archivedMap]);

  const isDark = theme.mode === 'dark';
  const findCornerBottom = 14 + Math.max(insets.bottom, 4);

  const onFindFabPressIn = useCallback(() => {
    Animated.spring(findFabScale, {
      toValue: 0.86,
      friction: 6,
      tension: 420,
      useNativeDriver: true,
    }).start();
  }, [findFabScale]);

  const onFindFabPressOut = useCallback(() => {
    Animated.spring(findFabScale, {
      toValue: 1,
      friction: 3.2,
      tension: 160,
      useNativeDriver: true,
    }).start();
  }, [findFabScale]);
  const headerProfileFallback = useMemo(() => {
    const base = avatarStyleForGender(session?.gender);
    if (base.glyph !== '•') return base;
    const name = (session?.displayName || '').trim();
    const letter = name.length ? name.slice(0, 1).toUpperCase() : '?';
    return { ...base, glyph: letter };
  }, [session?.gender, session?.displayName]);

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
            compact
            value={segment}
            onChange={onChatsSegmentChange}
            options={[
              { key: 'circles', label: isZh ? '圈子' : 'Circles' },
              { key: 'private', label: isZh ? '个人' : 'Personal' },
            ]}
          />
        }
        topRowTrailing={
          <View style={styles.headerTrailingRow}>
            <Pressable
              onPress={() => setActiveTab('you')}
              style={({ pressed }) => [
                styles.headerProfileBtn,
                {
                  opacity: pressed ? 0.86 : 1,
                  borderColor: theme.listAvatarBorder,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={isZh ? '个人资料与设置' : 'Profile and settings'}
            >
              {headerAvatarUri && !headerAvatarFailed ? (
                <Image
                  source={{ uri: headerAvatarUri }}
                  style={styles.headerProfileImg}
                  onError={() => setHeaderAvatarFailed(true)}
                />
              ) : (
                <View
                  style={[
                    styles.headerProfileImg,
                    {
                      backgroundColor: headerProfileFallback.bg,
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                  ]}
                >
                  <Text style={[styles.headerProfileGlyph, { color: headerProfileFallback.fg }]}>
                    {headerProfileFallback.glyph}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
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
                : showArchived
                  ? isZh
                    ? '没有已归档的会话。'
                    : 'Nothing archived here.'
                  : segment === 'circles'
                    ? isZh
                      ? '还没有圈子或群组。在发现页加入圈子，或创建群组。'
                      : 'No circles or groups yet. Join from Explore or create a group.'
                    : isZh
                      ? '个人文件夹还没有对话。'
                      : 'No conversations in Personal yet.'}
            </Text>
          </View>
        ) : null}

        {!loading ? (
          <FlatList
            data={visibleRows}
            keyExtractor={(item) => item.id}
            initialNumToRender={14}
            maxToRenderPerBatch={10}
            windowSize={12}
            updateCellsBatchingPeriod={50}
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
                onPress={onOpenChat}
                onRequestRowActions={onRequestRowActions}
                onAvatarPress={onAvatarPressRow}
              />
            )}
            ListFooterComponent={
              <View style={styles.listFooter}>
                <Lock size={14} color={theme.securityPositive} strokeWidth={2.2} />
                <View style={styles.listFooterTextRow}>
                  {onOpenE2eeInfo ? (
                    <>
                      <Pressable
                        onPress={onOpenE2eeInfo}
                        accessibilityRole="link"
                        accessibilityLabel={
                          isZh
                            ? '了解 Circle 的安全、加密与 Ghosts 保护'
                            : 'Learn about security, encryption, and how Ghosts protects your Circle experience'
                        }
                        style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }]}
                      >
                        <Text
                          style={[
                            styles.listFooterLink,
                            { color: theme.securityPositive, textDecorationLine: 'none' },
                          ]}
                        >
                          {isZh ? '私密且受保护' : 'Private & protected'}
                        </Text>
                      </Pressable>
                      <Text style={[styles.listFooterText, { color: theme.textMuted }]}>
                        {isZh ? ' · 端到端聊天与加密应用流量（Ghosts）' : ' · E2E chats, encrypted app traffic (Ghosts)'}
                      </Text>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.listFooterLink, { color: theme.securityPositive }]}>
                        {isZh ? '私密且受保护' : 'Private & protected'}
                      </Text>
                      <Text style={[styles.listFooterText, { color: theme.textMuted }]}>
                        {isZh ? ' · 端到端聊天与加密应用流量（Ghosts）' : ' · E2E chats, encrypted app traffic (Ghosts)'}
                      </Text>
                    </>
                  )}
                </View>
              </View>
            }
            contentContainerStyle={[styles.listContent, { backgroundColor: theme.listRowBg }]}
            showsVerticalScrollIndicator={false}
          />
        ) : null}

        {!loading && archivedCount > 0 ? (
          <Pressable
            onPress={() => setShowArchived((v) => !v)}
            style={[
              styles.listArchiveFABWrap,
              {
                bottom: findCornerBottom + 56,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              showArchived
                ? isZh
                  ? '显示活跃聊天'
                  : 'Show active chats'
                : isZh
                  ? `查看已归档聊天，${archivedCount} 个`
                  : `View archived chats, ${archivedCount} items`
            }
          >
            <View
              style={[
                styles.listArchiveFAB,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: showArchived ? theme.accent : theme.border,
                },
              ]}
            >
              <Archive size={18} color={showArchived ? theme.accent : theme.icon} strokeWidth={2.3} />
              <View style={[styles.archiveCountDot, { backgroundColor: theme.accent }]}>
                <Text style={[styles.archiveCountText, { color: theme.accentFg }]}>
                  {archivedCount > 99 ? '99+' : String(archivedCount)}
                </Text>
              </View>
            </View>
          </Pressable>
        ) : null}

        {!loading ? (
          <Pressable
            onPressIn={onFindFabPressIn}
            onPressOut={onFindFabPressOut}
            onPress={() => {
              if (segment === 'circles') {
                setCreateGroupOpen(true);
                return;
              }
              if (segment !== 'private') setSegment('private');
              setShowDiscoverUsers(true);
            }}
            style={[styles.listCornerFABWrap, { bottom: findCornerBottom }]}
            accessibilityRole="button"
            accessibilityLabel={
              segment === 'circles'
                ? isZh
                  ? '创建群组'
                  : 'Create group'
                : isZh
                  ? '查找用户开始私聊'
                  : 'Find people to chat'
            }
          >
            <Animated.View
              style={[
                styles.listCornerFAB,
                {
                  transform: [{ scale: findFabScale }],
                  backgroundColor: theme.accent,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.55)',
                },
              ]}
            >
              {segment === 'circles' ? (
                <Users size={20} color={theme.accentFg} strokeWidth={2.4} />
              ) : (
                <Search size={20} color={theme.accentFg} strokeWidth={2.4} />
              )}
            </Animated.View>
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

      <CreateGroupModal
        visible={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        userId={sessionUserId}
        onCreated={(prefixed) => {
          setCreateGroupOpen(false);
          void loadData();
          onOpenChat(prefixed);
        }}
      />

      <ChatRowActionsSheet
        visible={actionRow != null}
        title={actionRow?.title ?? ''}
        kind={actionRow?.kind ?? 'circle'}
        isPinned={actionRow ? isPinned(actionRow.kind, actionRow.id) : false}
        isMuted={actionRow ? isMuted(actionRow.kind, actionRow.id) : false}
        isArchived={actionRow ? isArchived(actionRow.kind, actionRow.id) : false}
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
        onToggleArchive={() => {
          if (!actionRow) return;
          toggleArchive(actionRow.kind, actionRow.id);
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
          if (isSupportDmRowId(row.id)) return;
          const peer = readDmPeerId(row.id);
          if (!peer) return;

          const title = isZh ? '移除聊天' : 'Remove chat';
          const body = isZh ? `从列表中移除“${row.title}”？` : `Remove “${row.title}” from this list?`;

          const run = async () => {
            if (sessionUserId) {
              try {
                await hideDmFromListApi(sessionUserId, peer);
              } catch (e) {
                Alert.alert(
                  isZh ? '移除失败' : 'Could not remove',
                  e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
                );
                return;
              }
            }
            hideChat('private', row.id);
            useNotificationStore.getState().setUnreadCount(peer, 'private', 0);
            void loadData();
          };

          if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
            if (!window.confirm(`${title}\n\n${body}`)) return;
            void run();
            return;
          }

          Alert.alert(title, body, [
            { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
            { text: isZh ? '移除' : 'Remove', style: 'destructive', onPress: () => void run() },
          ]);
        }}
        onBlockUser={
          sessionUserId
            ? () => {
                const row = actionRow;
                setActionRow(null);
                if (!row || row.kind !== 'private') return;
                const peer = readDmPeerId(row.id);
                if (!peer) return;

                const title = isZh ? '拉黑用户' : 'Block user';
                const body = isZh
                  ? `将“${row.title}”拉黑？双方将无法看到对方动态，此对话会从列表移除。`
                  : `Block “${row.title}”? You will not see each other’s activity and this chat leaves your list.`;

                const run = async () => {
                  try {
                    await blockUserApi(sessionUserId, peer);
                    await hideDmFromListApi(sessionUserId, peer).catch(() => {});
                    hideChat('private', row.id);
                    useNotificationStore.getState().setUnreadCount(peer, 'private', 0);
                    await loadData();
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.alert(isZh ? '已拉黑' : 'Blocked');
                    } else {
                      Alert.alert(isZh ? '已拉黑' : 'Blocked', isZh ? '该用户已被拉黑。' : 'This user is blocked.');
                    }
                  } catch (e) {
                    Alert.alert(
                      isZh ? '操作失败' : 'Could not block',
                      e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
                    );
                  }
                };

                if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
                  if (!window.confirm(`${title}\n\n${body}`)) return;
                  void run();
                  return;
                }

                Alert.alert(title, body, [
                  { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                  { text: isZh ? '拉黑' : 'Block', style: 'destructive', onPress: () => void run() },
                ]);
              }
            : undefined
        }
        onGroupLeave={() => {
          const row = actionRow;
          setActionRow(null);
          if (!row || row.kind !== 'group' || !sessionUserId || !row.groupChatId) return;
          Alert.alert(isZh ? '退出群组' : 'Leave group', isZh ? `离开“${row.title}”？` : `Leave “${row.title}”?`, [
            { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
            {
              text: isZh ? '退出' : 'Leave',
              style: 'destructive',
              onPress: () => {
                void (async () => {
                  try {
                    await leaveUserGroupApi(sessionUserId, row.groupChatId!);
                    await loadData();
                  } catch (e) {
                    Alert.alert(
                      isZh ? '操作失败' : 'Could not leave',
                      e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
                    );
                  }
                })();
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
        onBlock={
          sessionUserId
            ? () => {
                const row = avatarActionRow;
                setAvatarActionRow(null);
                if (!row) return;
                const peer = readDmPeerId(row.id);
                if (!peer) return;

                const title = isZh ? '拉黑用户' : 'Block user';
                const body = isZh
                  ? `将“${row.title}”拉黑？双方将无法看到对方动态，此对话会从列表移除。`
                  : `Block “${row.title}”? You will not see each other’s activity and this chat leaves your list.`;

                const run = async () => {
                  try {
                    await blockUserApi(sessionUserId, peer);
                    await hideDmFromListApi(sessionUserId, peer).catch(() => {});
                    hideChat('private', row.id);
                    useNotificationStore.getState().setUnreadCount(peer, 'private', 0);
                    await loadData();
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.alert(isZh ? '已拉黑' : 'Blocked');
                    } else {
                      Alert.alert(isZh ? '已拉黑' : 'Blocked', isZh ? '该用户已被拉黑。' : 'This user is blocked.');
                    }
                  } catch (e) {
                    Alert.alert(
                      isZh ? '操作失败' : 'Could not block',
                      e instanceof Error ? e.message : isZh ? '请重试。' : 'Please try again.'
                    );
                  }
                };

                if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
                  if (!window.confirm(`${title}\n\n${body}`)) return;
                  void run();
                  return;
                }

                Alert.alert(title, body, [
                  { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                  { text: isZh ? '拉黑' : 'Block', style: 'destructive', onPress: () => void run() },
                ]);
              }
            : undefined
        }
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
  listCornerFABWrap: {
    position: 'absolute',
    right: 14,
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  listCornerFAB: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { boxShadow: '0 10px 26px rgba(2, 6, 23, 0.32)' },
      ios: {
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
      },
      default: { elevation: 10 },
    }),
  },
  listArchiveFABWrap: {
    position: 'absolute',
    right: 14,
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  listArchiveFAB: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { boxShadow: '0 8px 20px rgba(2, 6, 23, 0.22)' },
      ios: {
        shadowColor: '#020617',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      default: { elevation: 7 },
    }),
  },
  archiveCountDot: {
    position: 'absolute',
    right: -2,
    top: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  archiveCountText: {
    fontSize: 9,
    fontWeight: '800',
    lineHeight: 11,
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
  },
  skeletonWrap: { paddingTop: 4 },
  skeletonRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  skeletonAvatar: { width: 48, height: 48, borderRadius: 24 },
  skeletonMid: { flex: 1, gap: 6 },
  skeletonLineLg: { width: '52%', height: 12, borderRadius: 999 },
  skeletonLineSm: { width: '36%', height: 10, borderRadius: 999 },
  emptyBox: {
    marginTop: 12,
    marginHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
  },
  emptyText: { fontWeight: '600' },
  errorBox: {
    marginTop: 8,
    marginBottom: 6,
    marginHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
  },
  errorText: { fontWeight: '700' },
  headerTrailingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  headerProfileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerProfileImg: { width: '100%', height: '100%', borderRadius: 19 },
  headerProfileGlyph: { fontSize: 16, fontWeight: '800' },
});
