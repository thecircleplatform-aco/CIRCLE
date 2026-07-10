import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, InteractionManager, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, Droplets, Lock, Search, StickyNote, UserPlus, Users } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatListRow, type ChatListAvatarAnchorRect } from '../../components/ChatListRow';
import { PremiumFlashList } from '../../components/premium/PremiumFlashList';
import ChatRowActionsSheet from '../../components/chats/ChatRowActionsSheet';
import SecureChatSetupSheet from '../../components/secureChat/SecureChatSetupSheet';
import { SecureChatVaultBanner } from '../../components/secureChat/SecureChatVaultBanner';
import { SecureChatLockScreen } from '../../components/secureChat/SecureChatLockScreen';
import { useSecureChatStore } from '../../hooks/useSecureChatStore';
import ChatAvatarQuickActionsModal from '../../components/chats/ChatAvatarQuickActionsModal';
import HeaderProfileQuickMenu, {
  type HeaderProfileQuickMenuAnchorRect,
} from '../../components/chats/HeaderProfileQuickMenu';
import CreateGroupModal from '../../components/chats/CreateGroupModal';
import CreatePrivateCircleScreen from '../community/CreatePrivateCircleScreen';
import { listPrivateCirclesApi, privateCircleRouteId } from '../../lib/community/privateCirclesApi';
import type { PrivateCircleSummary } from '../../lib/community/types';
import DiscoverUsersScreen from '../../components/chats/DiscoverUsersScreen';
import FindUserByIdModal from '../../components/chats/FindUserByIdModal';
import { AppListStateBlock } from '../../components/ui/AppListStateBlock';
import { SearchHeader } from '../../components/SearchHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
import { circleApiBaseUrl, resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import {
  blockUserApi,
  discoverCirclesApi,
  hideDmFromListApi,
  leaveCircleApi,
  leaveUserGroupApi,
  listPrivateDmChatsApi,
  ensureOfficialBroadcastApi,
  listUserGroupsApi,
  fetchActiveVoiceRoomsApi,
  type DiscoverCircle,
  type PrivateDmChat,
  type UserGroupListItem,
} from '../../lib/circleSpacesApi';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import {
  chatsListSnapshotHasRows,
  loadChatsListSnapshot,
  readChatsListMemoryCache,
  saveChatsListSnapshot,
} from '../../lib/chatsListStorage';
import { circleInfoPreviewFromDiscover } from '../../lib/circleInfoPreview';
import { prepareChatApiSession } from '../../lib/circleSession';
import {
  fetchCircleCatalogApi,
  ensureCircleStudioInstalledWithRetry,
  fetchMyCircleInstallsApi,
  fetchPinnedMessagesApi,
  fetchSavedMessagesApi,
  V1_MINI_CIRCLE_KIND,
  type CircleCatalogKind,
} from '../../lib/circleCatalogApi';
import { MART_ENABLED } from '../../lib/martFeature';
import { isMartMiniCircleKind, mergeMartCatalogItems, MART_MINI_CIRCLE_KINDS } from '../../lib/martMiniCircleCatalog';
import {
  loadMiniCircleRowsSnapshot,
  readMiniCircleRowsMemoryCache,
  saveMiniCircleRowsSnapshot,
  type MiniCircleRowCacheEntry,
} from '../../lib/miniCircleRowsStorage';
import {
  buildMiniCircleChatRow,
  defaultMiniCircleSubtitle,
  normalizeSaveMessagesTitle,
} from '../../lib/miniCircleRoutes';
import {
  CIRCLE_BROADCAST_KIND,
  CIRCLE_BROADCAST_ROW_ID,
  isOfficialBroadcastDmPeer,
  isOfficialBroadcastDmRowId,
  isCircleBroadcastMiniRowId,
  isHiddenSystemDmPeer,
  CHATS_LIST_HIDDEN_MINI_CIRCLE_KINDS,
} from '../../lib/officialBroadcast';
import { CIRCLE_OFFICIAL_AVATAR_KEY } from '../../lib/officialPublisher';
import { useNavigationStore } from '../../hooks/useNavigationStore';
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
import { requestOpenDropsNewCompose, setActiveTab } from '../../hooks/useNavigationStore';
import { shellFloatingNavClearance, shellScrollPaddingBottom } from '../../lib/shellLayout';
import { liveRoomCircleIdSet } from '../../lib/exploreOnTime';
import { avatarStyleForGender } from '../../lib/userGender';
import {
  CHATS_LIST_PATH_CIRCLES,
  chatsListPath,
  parseChatsListPath,
} from '../../lib/chatRoute';

type Props = {
  /** False when another bottom tab is selected (hides floating corner actions). */
  isTabActive?: boolean;
  /** Web: current `location.pathname` from the shell so list segment tracks URL and history. */
  webPathname?: string;
  onOpenChat: (targetId: string) => void;
  onOpenCircleInfo?: (circleSlug: string, preview?: import('../../lib/circleInfoPreview').CircleInfoPreview) => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  /** Opens in-app explainer (Chats footer “Private & protected” link). */
  onOpenE2eeInfo?: () => void;
  /** Opens note composer for the signed-in user (from header avatar quick menu). */
  onOpenNoteComposer?: () => void;
  /** Desktop split: list column only (no bottom nav clearance). */
  desktopListPane?: boolean;
};

type RowItem = {
  id: string;
  kind: ChatRowKind;
  title: string;
  subtitle: string;
  timestampLabel?: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  avatarIconKind?: 'bookmark';
  miniCircleKind?: CircleCatalogKind;
  miniCircleBannerUrl?: string | null;
  showOfficialBadge?: boolean;
  lastActivityAt: number;
  /** Circle slug or id for `leaveCircleApi`. */
  leaveCircleTarget: string;
  /** Canonical circle id for live-room badges. */
  circleId?: string;
  /** When `kind === 'group'`, chat UUID for leave API. */
  groupChatId?: string;
  isLiveNow?: boolean;
};

function miniCircleCacheToRow(entry: MiniCircleRowCacheEntry): RowItem {
  return {
    ...buildMiniCircleChatRow({
      catalogKind: entry.kind,
      title: entry.title,
      subtitle: entry.subtitle,
      timestampLabel: entry.timestampLabel,
      lastActivityAt: entry.lastActivityAt,
    }),
    miniCircleKind: entry.kind,
    miniCircleBannerUrl: entry.bannerUrl ?? entry.iconUrl ?? null,
    showOfficialBadge: true,
  };
}

function isSupportDmRowId(id: string): boolean {
  return typeof id === 'string' && id.startsWith('dm:support:');
}

function isPinnedInboxRowId(id: string): boolean {
  return isSupportDmRowId(id) || isOfficialBroadcastDmRowId(id);
}

/** Peer user id for a normal DM list row (`dm:<uuid>`), or null for support / invalid. */
function readDmPeerId(rowId: string): string | null {
  if (typeof rowId !== 'string' || !rowId.startsWith('dm:')) return null;
  const rest = rowId.slice(3);
  if (!rest || rest.startsWith('support:')) return null;
  return rest;
}

function userGroupToRowItem(g: UserGroupListItem, isZh: boolean): RowItem {
  return {
    id: `group:${g.chatId}`,
    kind: 'group',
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
  };
}

export default function ChatsScreen({
  isTabActive = true,
  webPathname,
  onOpenChat,
  onOpenCircleInfo,
  onOpenUserProfile,
  onOpenReportUser,
  onOpenE2eeInfo,
  onOpenNoteComposer,
  desktopListPane = false,
}: Props) {
  const { theme } = useShellTheme();
  const { martInstallSeq } = useNavigationStore();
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
  const [privateCircles, setPrivateCircles] = useState<PrivateCircleSummary[]>([]);
  const [liveCircleIds, setLiveCircleIds] = useState<Set<string>>(() => new Set());
  const [privateChats, setPrivateChats] = useState<PrivateDmChat[]>([]);
  const [officialBroadcastMeta, setOfficialBroadcastMeta] = useState<
    import('../../lib/circleSpacesApi').EnsureOfficialBroadcastResult | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState(false);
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
  const [createPrivateCircleOpen, setCreatePrivateCircleOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showDiscoverUsers, setShowDiscoverUsers] = useState(false);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [miniCircleRows, setMiniCircleRows] = useState<RowItem[]>([]);
  const [actionRow, setActionRow] = useState<RowItem | null>(null);
  const [avatarMenu, setAvatarMenu] = useState<{ row: RowItem; anchor: ChatListAvatarAnchorRect } | null>(
    null
  );
  const [headerQuickMenuAnchor, setHeaderQuickMenuAnchor] = useState<HeaderProfileQuickMenuAnchorRect | null>(
    null
  );
  const headerProfileMeasureRef = useRef<View>(null);
  const [secureSetupRow, setSecureSetupRow] = useState<RowItem | null>(null);
  const [pendingOpenRow, setPendingOpenRow] = useState<RowItem | null>(null);

  const vaultVisible = useSecureChatStore((s) => s.vaultVisible);
  const toggleVault = useSecureChatStore((s) => s.toggleVault);
  const globalSecure = useSecureChatStore((s) => s.global);
  const isProtected = useSecureChatStore((s) => s.isProtected);
  const isHiddenFromList = useSecureChatStore((s) => s.isHiddenFromList);
  const needsUnlock = useSecureChatStore((s) => s.needsUnlock);
  const getSecureEntry = useSecureChatStore((s) => s.getEntry);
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

  const applyChatsListSnapshot = useCallback((cached: ReturnType<typeof readChatsListMemoryCache>) => {
    if (!cached || !chatsListSnapshotHasRows(cached)) return false;
    setJoinedCircles(cached.joinedCircles);
    setUserGroups(cached.userGroups);
    setPrivateChats(
      cached.privateChats.filter((c) => c.isOfficialBroadcast || !isHiddenSystemDmPeer(c.peerUserId))
    );
    setPrivateCircles(cached.privateCircles);
    return true;
  }, []);

  useEffect(() => {
    const uid = session?.userId?.trim();
    if (!uid) {
      setJoinedCircles([]);
      setUserGroups([]);
      setPrivateChats([]);
      setPrivateCircles([]);
      setOfficialBroadcastMeta(null);
      setLoading(true);
      return;
    }
    applyChatsListSnapshot(readChatsListMemoryCache(uid, circleApiBaseUrl()));
    setLoading(false);
  }, [session?.userId, applyChatsListSnapshot]);

  const loadData = useCallback(async () => {
    setError(null);
    setOfflineNotice(false);
    const s = await prepareChatApiSession();
    setSessionUserId(s.userId);
    const apiBase = circleApiBaseUrl();
    const memCached = readChatsListMemoryCache(s.userId, apiBase);
    const hasMemCached = applyChatsListSnapshot(memCached);
    const cached = memCached ?? (await loadChatsListSnapshot(s.userId, apiBase));
    const hasCached = hasMemCached || chatsListSnapshotHasRows(cached);

    if (hasCached && cached) {
      applyChatsListSnapshot(cached);
    }

    if (!hasCached) {
      setLoading(true);
    }

    const coreSettled = await Promise.allSettled([
      discoverCirclesApi(s.userId, { limit: 60 }),
      listUserGroupsApi(s.userId, { limit: 40 }),
      listPrivateDmChatsApi(s.userId, { limit: 60 }),
      listPrivateCirclesApi(s.userId, { limit: 40 }),
    ]);
    const [liveRooms, ensuredOfficial] = await Promise.all([
      fetchActiveVoiceRoomsApi(s.userId, { limit: 40 }).catch(() => []),
      ensureOfficialBroadcastApi(s.userId).catch(() => null),
    ]);

    const failures: string[] = [];
    for (const r of coreSettled) {
      if (r.status === 'rejected') failures.push(humanizeCircleFetchError(r.reason, t));
    }

    const allCoreFailed = failures.length === coreSettled.length;
    if (allCoreFailed && chatsListSnapshotHasRows(cached) && cached) {
      setLiveCircleIds(new Set());
      setJoinedCircles(cached.joinedCircles);
      setUserGroups(cached.userGroups);
      setPrivateChats(cached.privateChats);
      setPrivateCircles(cached.privateCircles);
      setOfflineNotice(true);
      setLoading(false);
      return;
    }

    const circles =
      coreSettled[0].status === 'fulfilled'
        ? coreSettled[0].value
        : cached?.joinedCircles ?? [];
    const groups =
      coreSettled[1].status === 'fulfilled' ? coreSettled[1].value : cached?.userGroups ?? [];
    const dmList =
      coreSettled[2].status === 'fulfilled' ? coreSettled[2].value : cached?.privateChats ?? [];
    const dms = dmList;
    const pc =
      coreSettled[3].status === 'fulfilled' ? coreSettled[3].value : cached?.privateCircles ?? [];

    const joined = circles.filter((c) => c.isMember !== false);
    const listApisOk =
      coreSettled[0].status === 'fulfilled' ||
      coreSettled[1].status === 'fulfilled' ||
      coreSettled[2].status === 'fulfilled' ||
      coreSettled[3].status === 'fulfilled';

    setLiveCircleIds(liveRoomCircleIdSet(liveRooms));
    setJoinedCircles(joined);
    setUserGroups(groups);
    setPrivateChats(dms);
    setPrivateCircles(pc);
    setOfficialBroadcastMeta(ensuredOfficial);

    if (listApisOk) {
      void saveChatsListSnapshot(
        s.userId,
        {
          joinedCircles: joined,
          userGroups: groups,
          privateChats: dms,
          privateCircles: pc,
        },
        apiBase
      );
      setOfflineNotice(false);
    }

    if (allCoreFailed && !chatsListSnapshotHasRows(cached)) {
      setError(failures[0] ?? "Couldn't load chats.");
    }
    setLoading(false);
  }, [t, applyChatsListSnapshot]);

  useEffect(() => {
    if (!isTabActive) return undefined;
    let alive = true;
    const task = InteractionManager.runAfterInteractions(() => {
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
    });
    return () => {
      alive = false;
      task.cancel();
    };
  }, [loadData, t, isTabActive]);

  const loadMiniCircleRows = useCallback(async () => {
    if (!MART_ENABLED) {
      setMiniCircleRows([]);
      return;
    }

    try {
      const s = await prepareChatApiSession();
      const apiBase = circleApiBaseUrl();

      try {
        await ensureCircleStudioInstalledWithRetry(s.userId);
      } catch {
        /* catalog may be seeding — still show other mini-circles */
      }

      const memCached = readMiniCircleRowsMemoryCache(s.userId, apiBase);
      if (memCached?.rows.length) {
        setMiniCircleRows(
          memCached.rows
            .filter((e) => !CHATS_LIST_HIDDEN_MINI_CIRCLE_KINDS.has(e.kind))
            .map(miniCircleCacheToRow)
        );
      } else {
        const diskCached = await loadMiniCircleRowsSnapshot(s.userId, apiBase);
        if (diskCached?.rows.length) {
          setMiniCircleRows(
            diskCached.rows
              .filter((e) => !CHATS_LIST_HIDDEN_MINI_CIRCLE_KINDS.has(e.kind))
              .map(miniCircleCacheToRow)
          );
        }
      }

      const [catalog, installs, saved, pinned] = await Promise.all([
        fetchCircleCatalogApi(s.userId).catch(() => []),
        fetchMyCircleInstallsApi(s.userId).catch(() => []),
        fetchSavedMessagesApi(s.userId).catch(() => []),
        fetchPinnedMessagesApi(s.userId).catch(() => []),
      ]);

      const catalogByKind = new Map(
        mergeMartCatalogItems(catalog).map((c) => [c.kind, c])
      );
      const installByKind = new Map(
        installs.filter((i) => isMartMiniCircleKind(i.kind)).map((i) => [i.kind, i])
      );

      const rows: RowItem[] = [];
      const cacheEntries: MiniCircleRowCacheEntry[] = [];

      for (const kind of MART_MINI_CIRCLE_KINDS) {
        if (CHATS_LIST_HIDDEN_MINI_CIRCLE_KINDS.has(kind)) continue;
        const install = installByKind.get(kind);
        if (!install) continue;

        const item = catalogByKind.get(kind);
        let subtitle = defaultMiniCircleSubtitle(kind, isZh);
        let lastActivityAt = install.installedAt || Date.now();

        if (kind === V1_MINI_CIRCLE_KIND) {
          let saveSnippet = '';
          let saveActivityAt = 0;
          for (const row of saved) {
            const at = row.kind === 'ref' ? row.savedAt : row.createdAt;
            const text = row.kind === 'ref' ? row.snippet : row.body;
            if (at >= saveActivityAt) {
              saveActivityAt = at;
              saveSnippet = text;
            }
          }
          if (saveSnippet) subtitle = saveSnippet;
          lastActivityAt = Math.max(lastActivityAt, saveActivityAt || 0);
        } else if (kind === 'pinned_messages' && pinned.length > 0) {
          const latest = pinned.reduce((a, b) => (a.pinnedAt >= b.pinnedAt ? a : b));
          subtitle = latest.snippet || subtitle;
          lastActivityAt = Math.max(lastActivityAt, latest.pinnedAt);
        }

        const title =
          kind === V1_MINI_CIRCLE_KIND
            ? normalizeSaveMessagesTitle(install.title || item?.title)
            : install.title?.trim() || item?.title || kind;

        const bannerUrl = item?.bannerUrl ?? item?.iconUrl ?? null;

        cacheEntries.push({
          kind,
          title,
          subtitle,
          timestampLabel: lastActivityAt ? relativeTime(lastActivityAt) : undefined,
          lastActivityAt,
          bannerUrl,
          iconUrl: item?.iconUrl ?? bannerUrl,
        });

        rows.push({
          ...buildMiniCircleChatRow({
            catalogKind: kind,
            title,
            subtitle,
            timestampLabel: lastActivityAt ? relativeTime(lastActivityAt) : undefined,
            lastActivityAt,
            isZh,
          }),
          miniCircleKind: kind,
          miniCircleBannerUrl: bannerUrl,
          showOfficialBadge: true,
        });
      }

      setMiniCircleRows(rows);
      void saveMiniCircleRowsSnapshot(s.userId, cacheEntries, apiBase);
    } catch {
      /* keep cached rows if network fails */
    }
  }, [isZh]);

  useEffect(() => {
    if (!isTabActive) return undefined;
    void loadMiniCircleRows();
  }, [isTabActive, loadMiniCircleRows, martInstallSeq]);

  useEffect(() => {
    if (!isTabActive || segment !== 'private') return undefined;
    void loadMiniCircleRows();
  }, [isTabActive, segment, loadMiniCircleRows, martInstallSeq]);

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
    const visible = privateChats.filter(
      (c) => c.isOfficialBroadcast || !isHiddenSystemDmPeer(c.peerUserId)
    );
    const rows = q
      ? visible.filter((c) => c.peerDisplayName.toLowerCase().includes(q))
      : visible;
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

  const filteredPrivateCircles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? privateCircles.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.communityCircleId.toLowerCase().includes(q)
        )
      : privateCircles;
    return [...rows].sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0));
  }, [privateCircles, query]);

  useEffect(() => {
    if (loading) return;
    const { replaceUnreadFromLists } = useNotificationStore.getState();
    if (joinedCircles.length === 0 && privateChats.length === 0 && userGroups.length === 0) {
      replaceUnreadFromLists([], [], []);
      return;
    }
    replaceUnreadFromLists(joinedCircles, privateChats, userGroups);
  }, [loading, joinedCircles, privateChats, userGroups]);

  const broadcastComposerRow: RowItem | null = useMemo(() => {
    const subtitle =
      officialBroadcastMeta?.lastMessageText?.trim() ||
      (isZh ? '官方公告' : 'Official announcements');
    return {
      ...buildMiniCircleChatRow({
        catalogKind: CIRCLE_BROADCAST_KIND,
        title: isZh ? 'Circle 官方' : 'Circle Official',
        subtitle,
        lastActivityAt: officialBroadcastMeta?.lastActivityAt ?? Date.now(),
        isZh,
      }),
      miniCircleKind: CIRCLE_BROADCAST_KIND,
      showOfficialBadge: true,
    };
  }, [isZh, officialBroadcastMeta]);

  const mergedCircleAndGroupRows: RowItem[] = useMemo(() => {
    const circleRows: RowItem[] = filteredCircles.map((c) => {
      const cid = c.circleId || c.slug;
      const live =
        liveCircleIds.has(c.circleId) ||
        liveCircleIds.has(c.slug) ||
        (cid ? liveCircleIds.has(cid) : false);
      return {
        id: c.slug || c.circleId,
        kind: 'circle' as const,
        title: c.title,
        subtitle: live
          ? isZh
            ? `${c.memberCount} 位成员 · 正在直播`
            : `${c.memberCount} members · Live now`
          : isZh
            ? `${c.memberCount} 位成员`
            : `${c.memberCount} members`,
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
        circleId: c.circleId,
        isLiveNow: live,
      };
    });
    const groupRows: RowItem[] = filteredUserGroups.map((g) => userGroupToRowItem(g, isZh));
    const base = [...circleRows, ...groupRows];
    return base.sort((a, b) => b.lastActivityAt - a.lastActivityAt);
  }, [filteredCircles, filteredUserGroups, isZh, liveCircleIds]);

  const personalRows: RowItem[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const dmRows: RowItem[] = filteredPrivate.map((dm) => ({
      id: `dm:${dm.peerUserId}`,
      kind: 'private' as const,
      title: dm.peerDisplayName,
      subtitle: dm.lastMessageText?.trim() || (isZh ? '暂无消息' : 'No messages yet'),
      timestampLabel: relativeTime(dm.lastActivityAt),
      avatarUrl: dm.peerAvatarUrl,
      avatarGender: dm.peerGender,
      lastActivityAt: dm.lastActivityAt,
      leaveCircleTarget: '',
      showOfficialBadge: isOfficialBroadcastDmPeer(dm.peerUserId),
    }));
    const groupRows: RowItem[] = filteredUserGroups.map((g) => userGroupToRowItem(g, isZh));
    const rest = [...dmRows, ...groupRows]
      .filter((r) => !isOfficialBroadcastDmRowId(r.id))
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt);
    let miniRows: RowItem[] = miniCircleRows;
    if (broadcastComposerRow) {
      miniRows = [broadcastComposerRow, ...miniRows.filter((r) => r.id !== CIRCLE_BROADCAST_ROW_ID)];
    }
    if (q) {
      miniRows = miniRows.filter((row) => {
        const hay = `${row.title} ${row.subtitle}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return [...miniRows, ...rest];
  }, [filteredPrivate, filteredUserGroups, isZh, miniCircleRows, query, broadcastComposerRow]);

  const visibleRows: RowItem[] = useMemo(() => {
    const base = segment === 'circles' ? mergedCircleAndGroupRows : personalRows;
    const archPred = (r: RowItem) => isArchived(r.kind, r.id);
    const filtered = showArchived
      ? base.filter((r) => (isPinnedInboxRowId(r.id) ? false : archPred(r)))
      : base.filter((r) => (isPinnedInboxRowId(r.id) ? true : !archPred(r)));
    const notHidden = filtered.filter((r) => (isPinnedInboxRowId(r.id) ? true : !hidden[keyFor(r.kind, r.id)]));
    const vaultMode = vaultVisible && globalSecure.vaultGestureEnabled;
    const visible = notHidden.filter((r) => {
      if (isPinnedInboxRowId(r.id)) return true;
      const secureHidden = isHiddenFromList(r.kind, r.id);
      if (secureHidden && !vaultMode) return false;
      if (!secureHidden && vaultMode) return false;
      return true;
    });
    const sorted = sortChatRowsByPins(visible, pinOrder);
    const mini = sorted.filter((r) => r.kind === 'miniCircle');
    const rest = sorted.filter((r) => r.kind !== 'miniCircle');
    return [...mini, ...rest];
  }, [
    segment,
    mergedCircleAndGroupRows,
    personalRows,
    hidden,
    pinOrder,
    showArchived,
    archivedMap,
    vaultVisible,
    globalSecure.vaultGestureEnabled,
    isHiddenFromList,
  ]);

  const hiddenSecureCount = useMemo(() => {
    const base = segment === 'circles' ? mergedCircleAndGroupRows : personalRows;
    return base.filter((r) => isHiddenFromList(r.kind, r.id)).length;
  }, [segment, mergedCircleAndGroupRows, personalRows, isHiddenFromList]);

  const openChatRow = useCallback(
    (row: RowItem) => {
      if (isProtected(row.kind, row.id) && needsUnlock(row.kind, row.id)) {
        setPendingOpenRow(row);
        return;
      }
      if (isCircleBroadcastMiniRowId(row.id)) {
        onOpenChat(CIRCLE_BROADCAST_ROW_ID);
        return;
      }
      onOpenChat(row.id);
    },
    [isProtected, needsUnlock, onOpenChat]
  );

  const visibleRowsRef = useRef(visibleRows);
  visibleRowsRef.current = visibleRows;

  const onRequestRowActions = useCallback((rowId: string) => {
    const row = visibleRowsRef.current.find((r) => r.id === rowId);
    if (row) setActionRow(row);
  }, []);

  const onAvatarPressRow = useCallback((rowId: string, anchor: ChatListAvatarAnchorRect) => {
    if (!rowId.startsWith('dm:')) return;
    const row = visibleRowsRef.current.find((r) => r.id === rowId);
    if (row) setAvatarMenu({ row, anchor });
  }, []);

  const archivedCount = useMemo(() => {
    const base = segment === 'circles' ? mergedCircleAndGroupRows : personalRows;
    return base.filter((r) => isArchived(r.kind, r.id)).length;
  }, [segment, mergedCircleAndGroupRows, personalRows, archivedMap]);

  const isDark = theme.mode === 'dark';
  const findCornerBottom = desktopListPane ? 16 : shellFloatingNavClearance(insets.bottom);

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

  const openHeaderProfileQuickMenu = useCallback(() => {
    headerProfileMeasureRef.current?.measureInWindow((x, y, w, h) => {
      if (!w || !h) return;
      setHeaderQuickMenuAnchor((prev) => (prev ? null : { x, y, width: w, height: h }));
    });
  }, []);

  const headerQuickMenuItems = useMemo(
    () => [
      {
        key: 'friend',
        label: isZh ? '添加好友' : 'Add a friend',
        icon: <UserPlus size={20} color={theme.icon} strokeWidth={2.2} />,
        onPress: () => {
          if (segment !== 'private') setSegment('private');
          setShowDiscoverUsers(true);
        },
      },
      {
        key: 'drop',
        label: isZh ? '发布 Drop' : 'Make a drop',
        icon: <Droplets size={20} color={theme.icon} strokeWidth={2.2} />,
        onPress: () => requestOpenDropsNewCompose(),
      },
      {
        key: 'note',
        label: isZh ? '写笔记' : 'Write a note',
        icon: <StickyNote size={20} color={theme.icon} strokeWidth={2.2} />,
        onPress: () => {
          if (onOpenNoteComposer) onOpenNoteComposer();
          else Alert.alert(isZh ? '即将推出' : 'Coming soon');
        },
      },
    ],
    [isZh, onOpenNoteComposer, segment, theme.icon]
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      {showDiscoverUsers ? (
        <DiscoverUsersScreen
          userId={sessionUserId ?? session?.userId ?? null}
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
        brandMark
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
              onPress={openHeaderProfileQuickMenu}
              style={({ pressed }) => [
                styles.headerProfileBtn,
                {
                  opacity: pressed ? 0.86 : 1,
                  borderColor: theme.listAvatarBorder,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={isZh ? '快捷菜单' : 'Quick actions'}
            >
              <View ref={headerProfileMeasureRef} collapsable={false} style={styles.headerProfileMeasure}>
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
              </View>
            </Pressable>
          </View>
        }
      />

      <Animated.View style={[styles.listWrap, { opacity: fadeAnim }]}>
        {offlineNotice && !error ? (
          <View
            style={[
              styles.offlineBanner,
              { backgroundColor: theme.listRowBg, borderColor: theme.listRowBorder },
            ]}
          >
            <Text style={[styles.offlineBannerText, { color: theme.textMuted }]}>{t('chats.offlineBanner')}</Text>
          </View>
        ) : null}

        {error ? (
          <View
            style={[
              styles.errorBox,
              { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            ]}
          >
            <Text style={[styles.errorText, { color: theme.errorText }]}>{error}</Text>
            <Pressable
              onPress={() => void loadData()}
              style={({ pressed }) => [
                styles.errorRetryBtn,
                {
                  backgroundColor: theme.accent,
                  opacity: pressed ? 0.88 : 1,
                },
              ]}
            >
              <Text style={styles.errorRetryText}>
                {isZh ? '重试' : 'Try again'}
              </Text>
            </Pressable>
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
            <AppListStateBlock
              kind="paragraph"
              layout="feed"
              dense
              text={
                query.trim()
                  ? isZh
                    ? '没有匹配的聊天。'
                    : 'No chats match your search.'
                  : showArchived
                    ? isZh
                      ? '没有已归档的会话。'
                      : 'Nothing archived here.'
                    : segment === 'circles'
                      ? isZh
                        ? '还没有圈子或群组。在发现页加入圈子，或创建群组。'
                        : 'No circles or groups yet. Join from Explore or create a group.'
                      : isZh
                        ? '还没有个人对话或群组。发起聊天或创建群组。'
                        : 'No personal chats or groups yet. Message someone or create a group.'
              }
            />
          </View>
        ) : null}

        {!loading ? (
          <PremiumFlashList
            variant="chatRow"
            style={styles.listFlex}
            data={visibleRows}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
              globalSecure.vaultGestureEnabled ? (
                <SecureChatVaultBanner
                  hiddenCount={hiddenSecureCount}
                  vaultOpen={vaultVisible}
                  onToggle={toggleVault}
                />
              ) : null
            }
            renderItem={({ item }) => {
              const entry = getSecureEntry(item.kind, item.id);
              const locked = isProtected(item.kind, item.id) && needsUnlock(item.kind, item.id);
              return (
                <ChatListRow
                  id={item.id}
                  title={item.title}
                  subtitle={item.subtitle}
                  avatarUrl={item.avatarUrl}
                  avatarGender={item.avatarGender}
                  avatarIconKind={item.avatarIconKind}
                  miniCircleKind={item.miniCircleKind}
                  showOfficialBadge={item.showOfficialBadge ?? item.kind === 'miniCircle'}
                  timestampLabel={item.timestampLabel}
                  isPinned={isPinned(item.kind, item.id)}
                  isMuted={isMuted(item.kind, item.id)}
                  isSecureLocked={isProtected(item.kind, item.id)}
                  isSecureBlurred={locked && entry.blurPreview}
                  isLiveNow={item.isLiveNow}
                  onPress={() => openChatRow(item)}
                  onRequestRowActions={onRequestRowActions}
                  onAvatarPress={onAvatarPressRow}
                />
              );
            }}
            ListFooterComponent={
              <View style={styles.listFooter}>
                <Lock size={14} color={theme.securityPositive} strokeWidth={2.2} />
                <View style={styles.listFooterTextRow}>
                  {onOpenE2eeInfo ? (
                    <Pressable
                      onPress={onOpenE2eeInfo}
                      accessibilityRole="link"
                      accessibilityLabel={
                        isZh ? '了解 Circle 安全与加密' : 'Learn about Circle security and encryption'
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
                  ) : (
                    <Text style={[styles.listFooterLink, { color: theme.securityPositive }]}>
                      {isZh ? '私密且受保护' : 'Private & protected'}
                    </Text>
                  )}
                </View>
              </View>
            }
            contentContainerStyle={[
              styles.listContent,
              {
                backgroundColor: theme.listRowBg,
                paddingBottom: desktopListPane ? 16 : shellScrollPaddingBottom('floatingNav', insets.bottom),
              },
            ]}
            showsVerticalScrollIndicator={false}
          />
        ) : null}

        {isTabActive && !loading && archivedCount > 0 ? (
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

        {isTabActive && !loading ? (
          <Pressable
            onPressIn={onFindFabPressIn}
            onPressOut={onFindFabPressOut}
            onPress={() => {
              if (segment === 'circles') {
                Alert.alert(
                  isZh ? '创建' : 'Create',
                  isZh ? '选择要创建的空间类型' : 'Choose what to create',
                  [
                    {
                      text: isZh ? '私密圈子' : 'Private Circle',
                      onPress: () => setCreatePrivateCircleOpen(true),
                    },
                    { text: isZh ? '快速群组' : 'Quick group', onPress: () => setCreateGroupOpen(true) },
                    { text: isZh ? '取消' : 'Cancel', style: 'cancel' },
                  ]
                );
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

      <CreatePrivateCircleScreen
        visible={createPrivateCircleOpen}
        onClose={() => setCreatePrivateCircleOpen(false)}
        userId={sessionUserId}
        onCreated={(pcId) => {
          setCreatePrivateCircleOpen(false);
          void loadData();
          onOpenChat(privateCircleRouteId(pcId));
        }}
      />

      {pendingOpenRow ? (
        <View style={StyleSheet.absoluteFill}>
          <SecureChatLockScreen
            title={pendingOpenRow.title}
            subtitle="Unlock to open this protected chat"
            kind={pendingOpenRow.kind}
            listRowId={pendingOpenRow.id}
            onCancel={() => setPendingOpenRow(null)}
            onUnlocked={() => {
              const row = pendingOpenRow;
              setPendingOpenRow(null);
              onOpenChat(row.id);
            }}
          />
        </View>
      ) : null}

      <SecureChatSetupSheet
        visible={secureSetupRow != null}
        title={secureSetupRow?.title ?? ''}
        kind={secureSetupRow?.kind ?? 'circle'}
        listRowId={secureSetupRow?.id ?? ''}
        onClose={() => setSecureSetupRow(null)}
      />

      <ChatRowActionsSheet
        visible={actionRow != null}
        title={actionRow?.title ?? ''}
        kind={actionRow?.kind ?? 'circle'}
        isPinned={actionRow ? isPinned(actionRow.kind, actionRow.id) : false}
        isMuted={actionRow ? isMuted(actionRow.kind, actionRow.id) : false}
        isArchived={actionRow ? isArchived(actionRow.kind, actionRow.id) : false}
        isSecureProtected={actionRow ? isProtected(actionRow.kind, actionRow.id) : false}
        onSecureChat={
          actionRow
            ? () => {
                setSecureSetupRow(actionRow);
                setActionRow(null);
              }
            : undefined
        }
        onCircleInfo={
          actionRow?.kind === 'circle' && onOpenCircleInfo
            ? () => {
                const target = actionRow.leaveCircleTarget;
                const c = joinedCircles.find((x) => x.slug === target || x.circleId === target);
                onOpenCircleInfo(
                  target,
                  c
                    ? circleInfoPreviewFromDiscover(c)
                    : {
                        slug: target,
                        title: actionRow.title,
                        iconUrl: actionRow.avatarUrl ?? null,
                        isMember: true,
                      }
                );
              }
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
          if (isPinnedInboxRowId(row.id)) return;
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
                if (!peer || isPinnedInboxRowId(row.id)) return;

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
      <HeaderProfileQuickMenu
        visible={headerQuickMenuAnchor != null}
        anchorRect={headerQuickMenuAnchor}
        items={headerQuickMenuItems}
        onClose={() => setHeaderQuickMenuAnchor(null)}
      />
      <ChatAvatarQuickActionsModal
        visible={avatarMenu != null}
        anchorRect={avatarMenu?.anchor ?? null}
        title={avatarMenu?.row.title ?? ''}
        avatarUrl={avatarMenu?.row.avatarUrl}
        avatarGender={avatarMenu?.row.avatarGender}
        onClose={() => setAvatarMenu(null)}
        onMessage={() => {
          const row = avatarMenu?.row;
          setAvatarMenu(null);
          if (!row) return;
          onOpenChat(row.id);
        }}
        onReport={() => {
          const row = avatarMenu?.row;
          setAvatarMenu(null);
          if (!row || !onOpenReportUser || !row.id.startsWith('dm:')) return;
          onOpenReportUser(row.id.slice(3));
        }}
        onInfo={() => {
          const row = avatarMenu?.row;
          setAvatarMenu(null);
          if (!row || !onOpenUserProfile || !row.id.startsWith('dm:')) return;
          onOpenUserProfile(row.id.slice(3));
        }}
        onBlock={
          sessionUserId
            ? () => {
                const row = avatarMenu?.row;
                setAvatarMenu(null);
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
  const ts = Number(epochMs);
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const delta = Date.now() - ts;
  if (delta < 60_000) return 'now';
  if (delta < 3_600_000) return `${Math.max(1, Math.floor(delta / 60_000))}m`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)}h`;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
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
  /** FlatList fills `listWrap`; flexGrow lets short lists paint listRowBg down to the bottom nav. */
  listFlex: { flex: 1 },
  listContent: {
    flexGrow: 1,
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
  offlineBanner: {
    marginTop: 6,
    marginHorizontal: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  offlineBannerText: { fontSize: 13, fontWeight: '600' },
  errorBox: {
    marginTop: 8,
    marginBottom: 6,
    marginHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
  },
  errorText: { fontWeight: '700' },
  errorRetryBtn: {
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  errorRetryText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  headerTrailingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' },
  headerProfileBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerProfileMeasure: { width: '100%', height: '100%' },
  headerProfileImg: { width: '100%', height: '100%', borderRadius: 19 },
  headerProfileGlyph: { fontSize: 16, fontWeight: '800' },
});
