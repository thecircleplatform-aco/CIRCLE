import * as Clipboard from 'expo-clipboard';
import {
  Bell,
  BellOff,
  CircleDashed,
  CircleHelp,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  MoreHorizontal,
  Phone,
  StickyNote,
  UserPlus,
  Video,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewToken,
} from 'react-native';
import { io, type Socket } from 'socket.io-client';

import DropCard from './drops/DropCard';
import DropEditTextModal from './drops/DropEditTextModal';
import { TranslationPanel } from './TranslationPanel';
import { UserProfileOverflowMenu } from './UserProfileOverflowMenu';
import { BlurChrome } from './ui/BlurChrome';

/** Lazy break require cycle: UserProfileModal → UserProfileBody → (was) UserProfileModal. */
const UserProfileModalLazy = React.lazy(() =>
  import('./UserProfileModal').then((mod) => ({ default: mod.UserProfileModal }))
);

import {
  blockUserApi,
  fetchUserProfileFollowsApi,
  fetchDmPrefsApi,
  fetchUserProfileDropsApi,
  fetchUserProfileReviewsApi,
  fetchUserPublicProfileApi,
  openDmApi,
  postUserProfileReviewApi,
  postDmGiftApi,
  postDmPrefsApi,
  postDmSecretChatApi,
  type ProfileFollowUser,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import {
  deleteDropApi,
  editDropApi,
  joinCircleFromDropApi,
  mapDropPost,
  setCircleCreatorApi,
  toggleDropLikeApi,
  toggleDropSaveApi,
  type DropPost,
} from '../lib/dropsApi';
import {
  getContactNote,
  getDmAutoDeletePref,
  getDisableSharingPref,
  setDmAutoDeletePref,
  setDisableSharingPref,
  type DmAutoDeletePref,
} from '../lib/contactDmPrefs';
import { avatarStyleForGender } from '../lib/userGender';
import { presenceFromActivity } from '../lib/userPresence';
import { useChatListPreferencesStore } from '../hooks/useChatListPreferencesStore';
import { ensureSession } from '../lib/circleSession';
import { SAVED_DROPS_PATH } from '../lib/chatRoute';
import { translateText } from '../lib/translateApi';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import RepliesScreen from '../screens/RepliesScreen';
import ProfileNotesTab from './profile/ProfileNotesTab';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type UserProfileBodyProps = {
  sessionUserId: string | null;
  targetUserId: string | null;
  darkMode?: boolean;
  /** Parent can wire the header overflow button to the same menu as the old in-body “More”. */
  overflowMenuOpenRef?: React.MutableRefObject<(() => void) | null>;
  onToggleTheme?: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  onAfterOpenDm?: () => void;
  onInviteVoiceCall?: (ctx: { peerUserId: string; displayName: string; kind?: 'audio' | 'video' }) => void;
  /** Opens full-screen share page with profile URL + QR (web updates URL when provided). */
  onOpenAccountShare?: (userId: string) => void;
  /** Dedicated in-app report flow (full screen). */
  onOpenReportUser?: (userId: string) => void;
  /** Edit local private contact note (full screen). */
  onOpenEditContact?: (userId: string) => void;
  /** Open note composer for a target profile (full screen). */
  onOpenNoteComposer?: (targetUserId: string) => void;
};

function asDropRow(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

/** Avatar diameter in the profile hero (kept moderate for dense, professional layout). */
const AV = 88;
/** Pull avatar up over the cover by this many pixels (single overlap; avoids stacked negative margins on web). */
const AVATAR_OVERLAP = Math.round(AV * 0.41);

/**
 * Shared profile content (load + layout) for {@link UserProfileModal} and {@link UserProfileScreen}.
 * Flat “Telegram-style” layout: avatar, last-seen status with chevron to reveal Circle / Message / Mute / Call / Video, shared media. Account share / QR opens from the display name when wired.
 */
export function UserProfileBody({
  sessionUserId,
  targetUserId,
  darkMode = false,
  overflowMenuOpenRef,
  onToggleTheme,
  onOpenDirectMessage,
  onAfterOpenDm,
  onInviteVoiceCall,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
  onOpenNoteComposer,
}: UserProfileBodyProps) {
  type ProfileBottomTab = 'drops' | 'info' | 'notes' | 'status';
  const [profile, setProfile] = useState<PublicUserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [openingDm, setOpeningDm] = useState(false);
  const [drops, setDrops] = useState<unknown[]>([]);
  const [dropsLoading, setDropsLoading] = useState(false);
  const [dropsError, setDropsError] = useState<string | null>(null);
  const [circleBusy, setCircleBusy] = useState(false);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState(false);
  /** Peer profile: Circle / Message / … bar starts collapsed; chevron in the status row expands it. */
  const [peerActionsOpen, setPeerActionsOpen] = useState(false);
  const [followsOpen, setFollowsOpen] = useState(false);
  const [followsMode, setFollowsMode] = useState<'following' | 'followers'>('following');
  const [followRows, setFollowRows] = useState<ProfileFollowUser[]>([]);
  const [followsLoading, setFollowsLoading] = useState(false);
  const [followsErr, setFollowsErr] = useState<string | null>(null);
  const [viewerDisplayName, setViewerDisplayName] = useState('');
  const [viewerAvatarUrl, setViewerAvatarUrl] = useState<string | null>(null);
  const [profileDropPosts, setProfileDropPosts] = useState<DropPost[]>([]);
  const [visiblePostId, setVisiblePostId] = useState<string | null>(null);
  const [repliesPost, setRepliesPost] = useState<DropPost | null>(null);
  const [translationPanel, setTranslationPanel] = useState<{
    originalText: string;
    translatedText: string;
    languageLabel: string;
  } | null>(null);
  const [webDropEdit, setWebDropEdit] = useState<{ postId: string; text: string } | null>(null);
  const [nestedProfileUserId, setNestedProfileUserId] = useState<string | null>(null);
  const [activeProfileTab, setActiveProfileTab] = useState<ProfileBottomTab>('drops');
  const [contactNote, setContactNote] = useState('');
  const [contactNoteLoading, setContactNoteLoading] = useState(false);
  const [statusReviews, setStatusReviews] = useState<
    Array<{ id: string; reviewerDisplayName: string; rating: number; body: string; createdAt: number }>
  >([]);
  const [statusReviewsLoading, setStatusReviewsLoading] = useState(false);
  const [reviewRating, setReviewRating] = useState(4);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const { theme } = useShellTheme();
  const { lang } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isUiZh = lang === 'zh';
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 55 }).current;
  const onProfileDropViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ViewToken<DropPost>[] }) => {
      const row = viewableItems.find((v) => v.isViewable);
      if (row?.item?.id) setVisiblePostId(row.item.id);
      else if (!viewableItems.some((v) => v.isViewable)) setVisiblePostId(null);
    },
    []
  );

  type ProfileCircleUpdatedPayload = {
    actorUserId: string;
    targetUserId: string;
    circled: boolean;
    actorStats?: { followersCount?: number; followingCount?: number };
    targetStats?: { followersCount?: number; followingCount?: number };
  };

  function prefFromServerSec(sec: number): DmAutoDeletePref {
    if (sec >= 604800) return '7d';
    if (sec >= 86400) return '1d';
    return 'off';
  }

  type ChatListPrefs = ReturnType<typeof useChatListPreferencesStore.getState>;
  const toggleMute = useChatListPreferencesStore((s: ChatListPrefs) => s.toggleMute);
  const isDmMuted = useChatListPreferencesStore((s: ChatListPrefs) =>
    targetUserId ? s.isMuted('private', `dm:${targetUserId}`) : false
  );

  /** Match shell / Drops canvas so the feed is not a different color slab than the header. */
  const bg = darkMode ? theme.bg : '#f5f5f5';
  const surface = darkMode ? theme.surface2 : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.22)' : 'rgba(0, 0, 0, 0.06)';
  const iconStroke = darkMode ? '#e2e8f0' : '#0f172a';
  const accentSoft = darkMode ? 'rgba(56, 189, 248, 0.22)' : '#e0f2fe';
  const accentText = darkMode ? '#7dd3fc' : '#0369a1';
  const bottomNavGap = Math.max(6, insets.bottom);
  const contentBottomPad = 58 + bottomNavGap + 30;

  useEffect(() => {
    if (!sessionUserId || !targetUserId) {
      setProfile(null);
      setErr(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      setProfile(null);
      setDrops([]);
      setDropsError(null);
      try {
        const p = await fetchUserPublicProfileApi(sessionUserId, targetUserId);
        if (!cancelled) setProfile(p);
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId]);

  useEffect(() => {
    setActiveProfileTab('drops');
  }, [targetUserId]);

  useEffect(() => {
    const peer = targetUserId?.trim();
    if (!peer) {
      setContactNote('');
      setContactNoteLoading(false);
      return;
    }
    let cancelled = false;
    setContactNoteLoading(true);
    void (async () => {
      try {
        const note = await getContactNote(peer);
        if (!cancelled) setContactNote(note);
      } catch {
        if (!cancelled) setContactNote('');
      } finally {
        if (!cancelled) setContactNoteLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId || activeProfileTab !== 'status') {
      return;
    }
    let cancelled = false;
    setStatusReviewsLoading(true);
    void (async () => {
      try {
        const rows = await fetchUserProfileReviewsApi(sessionUserId, targetUserId, { limit: 12, offset: 0 });
        if (!cancelled) {
          setStatusReviews(rows);
        }
      } catch {
        if (!cancelled) {
          setStatusReviews([]);
        }
      } finally {
        if (!cancelled) setStatusReviewsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, activeProfileTab]);

  useEffect(() => {
    setPeerActionsOpen(false);
  }, [targetUserId]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId || !profile || profile.isSelf) return;
    let cancelled = false;
    void (async () => {
      try {
        const row = await fetchDmPrefsApi(sessionUserId, targetUserId);
        if (cancelled || !row.dmPrefs) return;
        await setDmAutoDeletePref(targetUserId, prefFromServerSec(row.dmPrefs.myAutoDeleteSec));
        await setDisableSharingPref(targetUserId, row.dmPrefs.myDisableSharing);
      } catch {
        /* older API or offline */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, profile]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId) {
      setDrops([]);
      setDropsLoading(false);
      setDropsError(null);
      return;
    }
    let cancelled = false;
    setDrops([]);
    setDropsLoading(true);
    setDropsError(null);
    void (async () => {
      try {
        const items = await fetchUserProfileDropsApi(sessionUserId, targetUserId, 72);
        if (!cancelled) {
          setDrops(items);
          setDropsError(null);
        }
      } catch {
        if (!cancelled) {
          setDrops([]);
          setDropsError('Could not load drops. You can try again later.');
        }
      } finally {
        if (!cancelled) setDropsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId]);

  useEffect(() => {
    setProfileDropPosts(
      drops.map((raw) => mapDropPost(asDropRow(raw))).filter((p) => Boolean(p.id))
    );
  }, [drops]);

  useEffect(() => {
    if (!sessionUserId) {
      setViewerDisplayName('');
      setViewerAvatarUrl(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setViewerDisplayName(s.displayName || (isUiZh ? 'Circle 用户' : 'Circle user'));
        setViewerAvatarUrl(s.avatarUrl ?? null);
      } catch {
        if (!cancelled) {
          setViewerDisplayName(isUiZh ? 'Circle 用户' : 'Circle user');
          setViewerAvatarUrl(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, isUiZh]);

  useEffect(() => {
    if (!sessionUserId || !targetUserId) return;
    let socket: Socket | null = null;
    let cancelled = false;

    const applyCounts = (
      next:
        | {
            followersCount?: number;
            followingCount?: number;
          }
        | undefined
    ) => {
      if (!next) return;
      setProfile((prev) => {
        if (!prev) return prev;
        const stats = prev.stats ?? {
          circlesJoined: 0,
          dropsPosted: 0,
          roomsHosted: 0,
          roomsJoined: 0,
          followersCount: 0,
          followingCount: 0,
        };
        return {
          ...prev,
          stats: {
            ...stats,
            followersCount: Number(next.followersCount ?? stats.followersCount ?? 0),
            followingCount: Number(next.followingCount ?? stats.followingCount ?? 0),
          },
        };
      });
    };

    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled || !s.accessToken) return;
        const url = circleApiBaseUrl();
        socket = io(url, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          timeout: 20000,
        });
        const identify = () => {
          socket?.emit('identify_app', { accessToken: s.accessToken });
        };
        const onCirclesUpdated = (payload: unknown) => {
          if (!payload || typeof payload !== 'object') return;
          const p = payload as ProfileCircleUpdatedPayload;
          if (typeof p.actorUserId !== 'string' || typeof p.targetUserId !== 'string') return;
          if (typeof p.circled !== 'boolean') return;
          if (p.targetUserId === targetUserId) {
            applyCounts(p.targetStats);
            if (p.actorUserId === sessionUserId) {
              setProfile((prev) => (prev ? { ...prev, isFollowing: p.circled } : prev));
            }
          }
          if (p.actorUserId === targetUserId) {
            applyCounts(p.actorStats);
          }
        };
        socket.on('connect', identify);
        socket.on('profile_circles_updated', onCirclesUpdated);
        if (socket.connected) identify();
      } catch {
        /* keep profile usable without realtime */
      }
    })();

    return () => {
      cancelled = true;
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, [sessionUserId, targetUserId]);

  const onMessage = useCallback(async () => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    if (!onOpenDirectMessage) {
      Alert.alert('Messages', 'Direct messages are not available here.');
      return;
    }
    setOpeningDm(true);
    try {
      await openDmApi(sessionUserId, targetUserId);
      onOpenDirectMessage(targetUserId);
      onAfterOpenDm?.();
    } catch (e) {
      Alert.alert('Could not open chat', e instanceof Error ? e.message : String(e));
    } finally {
      setOpeningDm(false);
    }
  }, [sessionUserId, targetUserId, profile?.isSelf, onOpenDirectMessage, onAfterOpenDm]);

  const onToggleCircle = useCallback(async () => {
    if (!sessionUserId || !targetUserId || profile?.isSelf || !profile) return;
    setCircleBusy(true);
    try {
      const next = await setCircleCreatorApi(sessionUserId, targetUserId, !profile.isFollowing);
      setProfile((p) => (p ? { ...p, isFollowing: next } : p));
    } catch (e) {
      Alert.alert('Contacts', e instanceof Error ? e.message : String(e));
    } finally {
      setCircleBusy(false);
    }
  }, [sessionUserId, targetUserId, profile]);

  const openSelfOverflow = useCallback(() => {
    if (!profile?.isSelf) return;
    if (onToggleTheme) {
      Alert.alert('Options', undefined, [
        { text: darkMode ? 'Light mode' : 'Dark mode', onPress: () => onToggleTheme() },
        { text: 'Cancel', style: 'cancel' },
      ]);
    } else {
      Alert.alert('Profile', 'You are viewing your profile.');
    }
  }, [profile?.isSelf, onToggleTheme, darkMode]);

  const runBlock = useCallback(() => {
    if (!sessionUserId || !targetUserId) return;
    Alert.alert('Block user?', 'You will not see each other’s activity.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Block',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await blockUserApi(sessionUserId, targetUserId);
              Alert.alert('Blocked', 'This member is blocked.');
            } catch (e) {
              Alert.alert('Block', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId]);

  const runDeleteContactFromMenu = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile) return;
    if (!profile.isFollowing) {
      Alert.alert('Delete Contact', 'This person is not in your contacts.');
      return;
    }
    Alert.alert('Delete contact?', 'Remove them from your contacts?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await setCircleCreatorApi(sessionUserId, targetUserId, false);
              setProfile((p) => (p ? { ...p, isFollowing: false } : p));
            } catch (e) {
              Alert.alert('Delete Contact', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId, profile]);

  const openPeerOverflow = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile || profile.isSelf) return;
    setOverflowMenuVisible(true);
  }, [sessionUserId, targetUserId, profile]);

  const openOverflowEntry = useCallback(() => {
    if (!sessionUserId || !targetUserId || !profile) return;
    if (profile.isSelf) openSelfOverflow();
    else openPeerOverflow();
  }, [sessionUserId, targetUserId, profile, openSelfOverflow, openPeerOverflow]);

  useEffect(() => {
    if (!overflowMenuOpenRef) return;
    if (profile && sessionUserId && targetUserId) {
      overflowMenuOpenRef.current = () => openOverflowEntry();
    } else {
      overflowMenuOpenRef.current = null;
    }
    return () => {
      overflowMenuOpenRef.current = null;
    };
  }, [overflowMenuOpenRef, profile, sessionUserId, targetUserId, openOverflowEntry]);

  const onToggleDmMute = useCallback(() => {
    if (!targetUserId) return;
    toggleMute('private', `dm:${targetUserId}`);
  }, [targetUserId, toggleMute]);

  const onOpenShareOrCopy = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenAccountShare) {
      onOpenAccountShare(targetUserId);
      return;
    }
    void (async () => {
      const id = profile?.circleId?.trim();
      if (!id) {
        Alert.alert('Username', 'No username on file.');
        return;
      }
      try {
        await Clipboard.setStringAsync(id);
        Alert.alert('Copied', 'Username copied to the clipboard.');
      } catch {
        Alert.alert('Copy', 'Could not copy to the clipboard.');
      }
    })();
  }, [targetUserId, onOpenAccountShare, profile?.circleId]);

  const startDmP2pFromProfile = useCallback(
    (kind: 'audio' | 'video') => {
      if (!onInviteVoiceCall || !targetUserId || !profile || profile.isSelf) {
        Alert.alert(kind === 'video' ? 'Video' : 'Call', `${kind === 'video' ? 'Video' : 'Voice'} calls are not available here.`);
        return;
      }
      onInviteVoiceCall({
        peerUserId: targetUserId,
        displayName: profile.displayName || 'Circle member',
        kind,
      });
    },
    [onInviteVoiceCall, targetUserId, profile]
  );

  const onCall = useCallback(() => {
    if (!onInviteVoiceCall || !targetUserId || !profile || profile.isSelf) {
      Alert.alert('Call', 'Voice calls are not available here.');
      return;
    }
    startDmP2pFromProfile('audio');
  }, [onInviteVoiceCall, targetUserId, profile, startDmP2pFromProfile]);

  const openFollows = useCallback((mode: 'following' | 'followers') => {
    setFollowsMode(mode);
    setFollowsOpen(true);
  }, []);

  useEffect(() => {
    const uid = sessionUserId?.trim();
    const tid = targetUserId?.trim();
    if (!followsOpen || !uid || !tid) return;
    let cancelled = false;
    setFollowsLoading(true);
    setFollowsErr(null);
    void (async () => {
      try {
        const rows = await fetchUserProfileFollowsApi(uid, tid, { mode: followsMode, limit: 80 });
        if (!cancelled) setFollowRows(rows);
      } catch (e) {
        if (!cancelled) {
          setFollowRows([]);
          setFollowsErr(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setFollowsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [followsOpen, followsMode, sessionUserId, targetUserId]);

  const openReportFlow = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenReportUser) onOpenReportUser(targetUserId);
    else Alert.alert('Report', 'Reporting is not available in this view.');
  }, [targetUserId, onOpenReportUser]);

  const openEditContactFlow = useCallback(() => {
    if (!targetUserId) return;
    if (onOpenEditContact) onOpenEditContact(targetUserId);
    else Alert.alert('Edit contact', 'Open the full profile to add a private note.');
  }, [targetUserId, onOpenEditContact]);

  const handleAutoDeletePicker = useCallback(() => {
    if (!targetUserId || !sessionUserId) return;
    void (async () => {
      const cur = await getDmAutoDeletePref(targetUserId);
      const fmt = (p: DmAutoDeletePref) => (p === 'off' ? 'Off' : p === '1d' ? 'After 1 day' : 'After 1 week');
      const sync = async (pref: DmAutoDeletePref) => {
        try {
          await setDmAutoDeletePref(targetUserId, pref);
          await postDmPrefsApi(sessionUserId, targetUserId, { autoDelete: pref });
          Alert.alert('Saved', 'Auto-delete is enforced on the server for this DM.');
        } catch (e) {
          Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
        }
      };
      Alert.alert(
        'Auto-delete messages',
        `Current: ${fmt(cur)}. The stricter window you or your contact picks applies on Circle’s servers (Fly.io).`,
        [
          { text: 'Off', onPress: () => void sync('off') },
          { text: 'After 1 day', onPress: () => void sync('1d') },
          { text: 'After 1 week', onPress: () => void sync('7d') },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    })();
  }, [targetUserId, sessionUserId]);

  const handleDisableSharingToggle = useCallback(() => {
    if (!targetUserId || !sessionUserId) return;
    void (async () => {
      const cur = await getDisableSharingPref(targetUserId);
      Alert.alert(
        cur ? 'Re-enable sharing?' : 'Disable sharing?',
        cur
          ? 'Allow copying and rich previews for messages in this DM (server + this device).'
          : 'When either person enables this, new and existing messages in the DM are marked protected on the server.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: cur ? 'Enable' : 'Disable',
            onPress: () => {
              void (async () => {
                try {
                  const next = !cur;
                  await setDisableSharingPref(targetUserId, next);
                  await postDmPrefsApi(sessionUserId, targetUserId, { disableSharing: next });
                  Alert.alert('Saved', 'Sharing rules updated for this DM.');
                } catch (e) {
                  Alert.alert('Save failed', e instanceof Error ? e.message : String(e));
                }
              })();
            },
          },
        ]
      );
    })();
  }, [targetUserId, sessionUserId]);

  const handleSendGift = useCallback(() => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    Alert.alert('Send a gift', 'Pick a quick emoji gift. They get a notification in Circle.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: '🎁',
        onPress: () => {
          void (async () => {
            try {
              await postDmGiftApi(sessionUserId, targetUserId, { emoji: '🎁', note: 'Thinking of you!' });
              Alert.alert('Sent', 'Your gift was delivered.');
            } catch (e) {
              Alert.alert('Gift failed', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
      {
        text: '⭐',
        onPress: () => {
          void (async () => {
            try {
              await postDmGiftApi(sessionUserId, targetUserId, { emoji: '⭐', note: 'Great work!' });
              Alert.alert('Sent', 'Your gift was delivered.');
            } catch (e) {
              Alert.alert('Gift failed', e instanceof Error ? e.message : String(e));
            }
          })();
        },
      },
    ]);
  }, [sessionUserId, targetUserId, profile?.isSelf]);

  const handleSecretChat = useCallback(() => {
    if (!sessionUserId || !targetUserId || profile?.isSelf) return;
    if (!onOpenDirectMessage) {
      Alert.alert('Secret chat', 'Open a direct message with this person from Chats.');
      return;
    }
    Alert.alert(
      'Secret chat',
      'Marks this DM as protected on the server and opens the conversation. Both people share the same thread.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Enable & open',
          onPress: () => {
            void (async () => {
              try {
                await postDmSecretChatApi(sessionUserId, targetUserId);
                await onMessage();
              } catch (e) {
                Alert.alert('Secret chat', e instanceof Error ? e.message : String(e));
              }
            })();
          },
        },
      ]
    );
  }, [sessionUserId, targetUserId, profile?.isSelf, onOpenDirectMessage, onMessage]);

  const handleAddToHome = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      type Pwa = { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: string }> };
      const d = (window as unknown as { __circleDeferredInstall?: Pwa }).__circleDeferredInstall;
      if (d && typeof d.prompt === 'function') {
        void (async () => {
          try {
            await d.prompt();
            if (d.userChoice) await d.userChoice;
          } catch {
            Alert.alert('Install', 'Use your browser menu → Install / Add to Home Screen.');
          }
        })();
        return;
      }
      Alert.alert('Add to Home Screen', 'Use your browser menu (⋮) → Install app, or bookmark this page.');
      return;
    }
    Alert.alert('Add to Home Screen', 'Install Circle from your store, or add a home screen shortcut from your launcher.');
  }, []);

  const presence = profile ? presenceFromActivity(profile.activity, Date.now()) : { online: false, label: null as string | null };
  const dropsSurfaceBg = theme.dropCardBg || theme.bg;
  const prefZh = (profile?.preferredLanguage || '').toLowerCase().startsWith('zh');

  const profileListHeader = profile ? (
        <View style={[styles.content, { backgroundColor: dropsSurfaceBg }]}>
          <View style={styles.hero}>
            <View style={styles.coverBleed}>
              {profile.bannerUrl?.trim() ? (
                <Image
                  source={{ uri: profile.bannerUrl.trim() }}
                  style={styles.coverImage}
                  resizeMode="cover"
                  accessibilityLabel="Profile cover"
                />
              ) : (
                <View
                  style={[
                    styles.coverPlaceholder,
                    {
                      backgroundColor: profile.accentColor?.trim()
                        ? `${profile.accentColor.trim()}33`
                        : darkMode
                          ? '#1e293b'
                          : '#e2e8f0',
                    },
                  ]}
                />
              )}
            </View>
            <View style={[styles.avatarRing, { marginTop: -AVATAR_OVERLAP }]}>
              {profile.avatarUrl?.trim() ? (
                <Image source={{ uri: profile.avatarUrl.trim() }} style={styles.avatarImgOnCover} />
              ) : (
                <View style={[styles.avatarPhOnCover, { backgroundColor: avatarStyleForGender(profile.gender).bg }]}>
                  <Text style={[styles.avatarPhText, { color: avatarStyleForGender(profile.gender).fg }]}>
                    {(profile.displayName.trim().slice(0, 1) || '?').toUpperCase()}
                  </Text>
                </View>
              )}
              {!profile.isSelf && presence.online ? (
                <View style={[styles.avatarOnlineDot, { borderColor: bg, backgroundColor: '#22c55e' }]} />
              ) : null}
            </View>
            {onOpenAccountShare && targetUserId ? (
              <Pressable
                onPress={onOpenShareOrCopy}
                style={({ pressed }) => [pressed && { opacity: 0.88 }]}
                accessibilityRole="button"
                accessibilityLabel="Profile link and QR code"
              >
                <Text style={[styles.displayName, { color: text }]} numberOfLines={2}>
                  {profile.displayName}
                </Text>
              </Pressable>
            ) : (
              <Text style={[styles.displayName, { color: text }]} numberOfLines={2}>
                {profile.displayName}
              </Text>
            )}
            {profile.stats ? (
              <View style={styles.followCountsRow}>
                <Pressable
                  style={styles.followCountItem}
                  onPress={() => openFollows('following')}
                  accessibilityRole="button"
                  accessibilityLabel="Open circling list"
                >
                  <Text style={[styles.followCountValue, { color: text }]}>
                    {Math.max(0, Math.floor(Number(profile.stats.followingCount || 0)))}
                  </Text>
                  <Text style={[styles.followCountLabel, { color: muted }]}>Circling</Text>
                </Pressable>
                <View style={[styles.followCountDivider, { backgroundColor: border }]} />
                <Pressable
                  style={styles.followCountItem}
                  onPress={() => openFollows('followers')}
                  accessibilityRole="button"
                  accessibilityLabel="Open circled by list"
                >
                  <Text style={[styles.followCountValue, { color: text }]}>
                    {Math.max(0, Math.floor(Number(profile.stats.followersCount || 0)))}
                  </Text>
                  <Text style={[styles.followCountLabel, { color: muted }]}>Circled By</Text>
                </Pressable>
              </View>
            ) : null}
            {profile.isSelf ? (
              <Text style={[styles.statusLineSingle, { color: muted }]} numberOfLines={2}>
                <Text style={{ fontWeight: '600', color: text }}>You</Text>
              </Text>
            ) : (
              <View style={styles.statusRowWithChevron}>
                <Text
                  style={[styles.statusLineInRow, { color: muted, textAlign: 'center' }]}
                  numberOfLines={2}
                  accessibilityLabel={
                    presence.label
                      ? presence.label
                      : 'Circle member. Use the chevron to show contact actions.'
                  }
                >
                  {presence.label ? (
                    <Text
                      style={{
                        color: presence.online ? (darkMode ? '#86efac' : '#15803d') : muted,
                        fontWeight: presence.online ? '600' : '500',
                      }}
                    >
                      {presence.label}
                    </Text>
                  ) : (
                    <Text style={{ color: muted, fontWeight: '500' }}>Circle member</Text>
                  )}
                </Text>
                <Pressable
                  onPress={() => setPeerActionsOpen((o) => !o)}
                  style={({ pressed }) => [styles.statusChevronBtn, { opacity: pressed ? 0.72 : 1 }]}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={peerActionsOpen ? 'Hide contact actions' : 'Show contact actions'}
                  accessibilityState={{ expanded: peerActionsOpen }}
                >
                  {peerActionsOpen ? (
                    <ChevronUp size={18} color={muted} strokeWidth={2} />
                  ) : (
                    <ChevronDown size={18} color={muted} strokeWidth={2} />
                  )}
                </Pressable>
              </View>
            )}
          </View>

          {!profile.isSelf && peerActionsOpen ? (
            <View style={[styles.actionBar, { borderColor: border, backgroundColor: surface }]}>
              <Pressable
                onPress={() => void onToggleCircle()}
                disabled={circleBusy}
                accessibilityRole="button"
                accessibilityLabel={profile.isFollowing ? 'Uncircle me' : 'Circle me'}
                style={({ pressed }) => [
                  styles.actionBarCell,
                  {
                    opacity: circleBusy ? 0.65 : pressed ? 0.88 : 1,
                  },
                  profile.isFollowing ? { backgroundColor: accentSoft } : null,
                ]}
              >
                {circleBusy ? (
                  <ActivityIndicator color={iconStroke} size="small" />
                ) : (
                  <>
                    <UserPlus
                      size={18}
                      color={profile.isFollowing ? iconStroke : accentText}
                      strokeWidth={2}
                    />
                    <Text style={[styles.actionLabel, { color: text }]}>
                      {profile.isFollowing ? 'Uncircle' : 'Circle'}
                    </Text>
                  </>
                )}
              </Pressable>
              <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
              <Pressable
                onPress={() => void onMessage()}
                disabled={openingDm || !onOpenDirectMessage}
                style={({ pressed }) => [
                  styles.actionBarCell,
                  {
                    opacity: openingDm ? 0.65 : pressed ? 0.88 : !onOpenDirectMessage ? 0.45 : 1,
                  },
                ]}
              >
                {openingDm ? (
                  <ActivityIndicator color={iconStroke} size="small" />
                ) : (
                  <>
                    <MessageCircle size={18} color={iconStroke} strokeWidth={2} />
                    <Text style={[styles.actionLabel, { color: text }]}>Message</Text>
                  </>
                )}
              </Pressable>
              <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
              <Pressable
                onPress={onToggleDmMute}
                style={({ pressed }) => [
                  styles.actionBarCell,
                  { opacity: pressed ? 0.88 : 1 },
                  isDmMuted && { backgroundColor: accentSoft },
                ]}
              >
                {isDmMuted ? (
                  <BellOff size={18} color={iconStroke} strokeWidth={2} />
                ) : (
                  <Bell size={18} color={iconStroke} strokeWidth={2} />
                )}
                <Text style={[styles.actionLabel, { color: text }]}>{isDmMuted ? 'Unmute' : 'Mute'}</Text>
              </Pressable>
              <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
              <Pressable
                onPress={() => onCall()}
                style={({ pressed }) => [styles.actionBarCell, { opacity: pressed ? 0.88 : 1 }]}
              >
                <Phone size={18} color={iconStroke} strokeWidth={2} />
                <Text style={[styles.actionLabel, { color: text }]}>Call</Text>
              </Pressable>
              <View style={[styles.actionBarVsep, { backgroundColor: border }]} />
              <Pressable
                onPress={() => {
                  startDmP2pFromProfile('video');
                }}
                style={({ pressed }) => [styles.actionBarCell, { opacity: pressed ? 0.88 : 1 }]}
              >
                <Video size={18} color={iconStroke} strokeWidth={2} />
                <Text style={[styles.actionLabel, { color: text }]}>Video</Text>
              </Pressable>
            </View>
          ) : null}

        </View>
  ) : null;

  const joinedText =
    profile?.joinedAt && profile.joinedAt > 0 ? new Date(profile.joinedAt).toLocaleDateString() : isUiZh ? 'Unknown' : 'Unknown';

  const renderInfoTab = () => (
    <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
      <Text style={[styles.tabPanelTitle, { color: text }]}>Info</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Bio</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.bio?.trim() || 'No bio yet'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Location</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.about?.location || 'Not set'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Languages</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{profile?.about?.languages || 'Not set'}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Joined</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>{joinedText}</Text>
      <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Stats</Text>
      <Text style={[styles.tabPanelRowValue, { color: text }]}>
        {`Drops ${profile?.stats?.dropsPosted ?? 0} · Circles ${profile?.stats?.circlesJoined ?? 0} · Rooms ${profile?.stats?.roomsJoined ?? 0}`}
      </Text>
    </View>
  );

  const renderNotesTab = () => {
    if (!sessionUserId || !targetUserId) return null;
    return (
      <ProfileNotesTab
        sessionUserId={sessionUserId}
        targetUserId={targetUserId}
        profileIsSelf={Boolean(profile?.isSelf)}
        darkMode={darkMode}
        onOpenNoteComposer={onOpenNoteComposer}
        onOpenProfile={(uid) => setNestedProfileUserId(uid)}
      />
    );
  };

  const statusInsights = profile?.statusInsights;
  const activityBars = statusInsights?.activityGraph?.bars7 || [];
  const activityBars30 = statusInsights?.activityGraph?.bars30 || [];
  const reviewRows = statusReviews.length > 0 ? statusReviews : statusInsights?.recentReviews || [];
  const onSubmitStatusReview = async () => {
    if (!sessionUserId || !targetUserId) return;
    if (!reviewBody.trim() || reviewBody.trim().length < 6) {
      Alert.alert('Review', 'Please write at least 6 characters.');
      return;
    }
    setReviewSubmitting(true);
    try {
      await postUserProfileReviewApi(sessionUserId, targetUserId, { rating: reviewRating, body: reviewBody.trim() });
      const rows = await fetchUserProfileReviewsApi(sessionUserId, targetUserId, { limit: 12, offset: 0 });
      setStatusReviews(rows);
      setReviewBody('');
      Alert.alert('Review posted', 'Thanks for sharing your review.');
    } catch (e) {
      Alert.alert('Review', e instanceof Error ? e.message : String(e));
    } finally {
      setReviewSubmitting(false);
    }
  };

  const renderStatusTab = () => (
    <View style={styles.statusTabWrap}>
      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Status</Text>
        <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Presence</Text>
        <Text style={[styles.tabPanelRowValue, { color: presence.online ? (darkMode ? '#86efac' : '#15803d') : text }]}>
          {presence.label || 'Offline'}
        </Text>
        <Text style={[styles.tabPanelRowLabel, { color: muted }]}>Activity this week</Text>
        {activityBars.length > 0 ? (
          <View style={styles.weekBars}>
            {activityBars.map((row, idx) => {
              const v = Number(row.posts || 0) + Number(row.messages || 0) + Number(row.voiceJoins || 0);
              return (
                <View
                  key={`bar-${idx}`}
                  style={[
                    styles.weekBar,
                    {
                      height: Math.max(6, Math.min(28, v * 3 + 6)),
                      backgroundColor: v > 0 ? theme.accent : theme.borderSubtle,
                    },
                  ]}
                />
              );
            })}
          </View>
        ) : (
          <Text style={[styles.tabPanelRowValue, { color: muted }]}>No activity data yet</Text>
        )}
        <Text style={[styles.tabPanelSubtle, { color: muted }]}>
          30d totals: Posts {activityBars30.reduce((s, d) => s + Number(d.posts || 0), 0)} · Messages{' '}
          {activityBars30.reduce((s, d) => s + Number(d.messages || 0), 0)} · Voice{' '}
          {activityBars30.reduce((s, d) => s + Number(d.voiceJoins || 0), 0)}
        </Text>
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Personality & Reputation</Text>
        <View style={styles.personaChips}>
          {(statusInsights?.persona?.labels || ['low-key']).map((label) => (
            <View key={label} style={[styles.personaChip, { backgroundColor: accentSoft }]}>
              <Text style={[styles.personaChipText, { color: accentText }]}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.reputationRow}>
          <View style={[styles.reputationTile, { borderColor: border }]}>
            <Text style={[styles.reputationValue, { color: text }]}>{statusInsights?.reputation?.composite ?? 0}</Text>
            <Text style={[styles.reputationLabel, { color: muted }]}>Composite</Text>
          </View>
          <View style={[styles.reputationTile, { borderColor: border }]}>
            <Text style={[styles.reputationValue, { color: text }]}>{statusInsights?.reputation?.activityScore ?? 0}</Text>
            <Text style={[styles.reputationLabel, { color: muted }]}>Activity</Text>
          </View>
          <View style={[styles.reputationTile, { borderColor: border }]}>
            <Text style={[styles.reputationValue, { color: text }]}>{statusInsights?.reputation?.reviewScore ?? 0}</Text>
            <Text style={[styles.reputationLabel, { color: muted }]}>Review</Text>
          </View>
        </View>
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>AI Suggestions</Text>
        {(statusInsights?.aiSuggestions || ['No AI suggestions yet.']).map((tip, idx) => (
          <Text key={`tip-${idx}`} style={[styles.tabPanelBullet, { color: text }]}>
            {'\u2022'} {tip}
          </Text>
        ))}
      </View>

      <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
        <Text style={[styles.tabPanelTitle, { color: text }]}>Public Reviews</Text>
        <Text style={[styles.tabPanelSubtle, { color: muted }]}>
          Avg {Number(statusInsights?.reviewsSummary?.avgRating || 0).toFixed(1)} / 5 from{' '}
          {statusInsights?.reviewsSummary?.totalReviews ?? 0} reviews
        </Text>
        {statusReviewsLoading ? (
          <ActivityIndicator size="small" color={theme.accent} />
        ) : reviewRows.length > 0 ? (
          reviewRows.slice(0, 6).map((r) => (
            <View key={r.id} style={[styles.reviewRow, { borderColor: border }]}>
              <Text style={[styles.reviewAuthor, { color: text }]}>{r.reviewerDisplayName}</Text>
              <Text style={[styles.reviewMeta, { color: muted }]}>
                {`${'★'.repeat(Math.max(0, Math.min(5, Math.floor(r.rating || 0))))} · ${new Date(r.createdAt || 0).toLocaleDateString()}`}
              </Text>
              <Text style={[styles.reviewBody, { color: text }]}>{r.body}</Text>
            </View>
          ))
        ) : (
          <Text style={[styles.tabPanelRowValue, { color: muted }]}>No public reviews yet.</Text>
        )}
      </View>

      {!profile?.isSelf ? (
        <View style={[styles.tabPanelCard, { backgroundColor: surface, borderColor: border }]}>
          <Text style={[styles.tabPanelTitle, { color: text }]}>Write a Review</Text>
          <View style={styles.ratingPickerRow}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Pressable
                key={`star-${star}`}
                onPress={() => setReviewRating(star)}
                style={({ pressed }) => [styles.ratingStarBtn, pressed && { opacity: 0.7 }]}
              >
                <Text style={[styles.ratingStarText, { color: star <= reviewRating ? theme.accent : theme.textMuted }]}>
                  ★
                </Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            value={reviewBody}
            onChangeText={setReviewBody}
            placeholder="Share your experience..."
            placeholderTextColor={theme.textMuted}
            multiline
            style={[styles.reviewInput, { borderColor: border, color: text, backgroundColor: surface }]}
          />
          <Pressable
            onPress={() => void onSubmitStatusReview()}
            disabled={reviewSubmitting}
            style={({ pressed }) => [
              styles.submitReviewBtn,
              { backgroundColor: theme.accent, opacity: reviewSubmitting ? 0.7 : pressed ? 0.85 : 1 },
            ]}
          >
            <Text style={[styles.submitReviewBtnText, { color: theme.accentFg }]}>
              {reviewSubmitting ? 'Submitting...' : 'Submit review'}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  return (
    <>
      {loading ? (
        <ScrollView
          style={styles.scrollFlex}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollBody, { backgroundColor: bg }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.centerPad}>
            <ActivityIndicator size="large" color={accentText} />
            <Text style={[styles.muted, { color: muted, marginTop: 12 }]}>Loading profile…</Text>
          </View>
        </ScrollView>
      ) : err ? (
        <ScrollView
          style={styles.scrollFlex}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollBody, { backgroundColor: bg }]}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.centerPad}>
            <Text
              style={[styles.errorText, { color: darkMode ? '#fecaca' : '#b91c1c' }]}
              selectable
            >
              {err === 'not_found' ? 'This profile is hidden or not available.' : err}
            </Text>
          </View>
        </ScrollView>
      ) : profile && activeProfileTab === 'drops' ? (
        <FlatList
          style={[styles.scrollFlex, { backgroundColor: dropsSurfaceBg }]}
          data={profileDropPosts}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollBody,
            styles.profileFeedContent,
            { backgroundColor: dropsSurfaceBg, paddingHorizontal: 0, flexGrow: 1, paddingBottom: contentBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onProfileDropViewableItemsChanged}
          ListHeaderComponent={profileListHeader}
          ListFooterComponent={
            !profile.isSelf && !overflowMenuOpenRef ? (
              <View style={[styles.content, { backgroundColor: dropsSurfaceBg }]}>
                <Pressable
                  onPress={() => openPeerOverflow()}
                  style={({ pressed }) => [styles.inlineMore, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <MoreHorizontal size={22} color={muted} strokeWidth={2} />
                  <Text style={[styles.inlineMoreText, { color: muted }]}>More options</Text>
                </Pressable>
              </View>
            ) : null
          }
          ListEmptyComponent={
            <View style={[styles.profileDropsEmptyWrap, { backgroundColor: dropsSurfaceBg }]}>
              {dropsLoading ? (
                <View style={styles.profileDropsEmptyInner}>
                  <ActivityIndicator size="large" color={theme.accent} />
                  <Text style={[styles.profileDropsEmptyBody, { color: theme.textMuted }]}>
                    {prefZh ? '加载动态中…' : 'Loading drops…'}
                  </Text>
                </View>
              ) : dropsError ? (
                <Text style={[styles.profileDropsEmptyBody, { color: theme.textMuted }]}>{dropsError}</Text>
              ) : (
                <View style={styles.profileDropsEmptyInner}>
                  <Text style={[styles.profileDropsEmptyTitle, { color: theme.text }]}>
                    {prefZh ? '这里还没有内容' : 'Nothing here yet'}
                  </Text>
                  <Text style={[styles.profileDropsEmptySub, { color: theme.textMuted }]}>
                    {profile.isSelf
                      ? prefZh
                        ? '你还没有发布过动态。'
                        : "You haven't posted any drops yet."
                      : prefZh
                        ? '暂无可见动态。'
                        : 'No drops to show yet.'}
                  </Text>
                </View>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <DropCard
              item={item}
              viewerUserId={sessionUserId}
              viewerDisplayName={viewerDisplayName}
              viewerAvatarUrl={viewerAvatarUrl}
              isMediaActive={visiblePostId === item.id}
              onLike={async (postId) => {
                if (!sessionUserId) return;
                const liked = await toggleDropLikeApi(sessionUserId, postId);
                setProfileDropPosts((prev) =>
                  prev.map((p) =>
                    p.id === postId
                      ? { ...p, likedByMe: liked, likeCount: Math.max(0, p.likeCount + (liked ? 1 : -1)) }
                      : p
                  )
                );
              }}
              onSave={async (postId) => {
                if (!sessionUserId) return;
                const saved = await toggleDropSaveApi(sessionUserId, postId);
                setProfileDropPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, savedByMe: saved } : p)));
                if (saved) {
                  Alert.alert(
                    isUiZh ? '已保存动态' : 'Drop saved',
                    isUiZh ? '已添加到已保存动态。' : 'Added to Saved Drops.',
                    [
                      { text: isUiZh ? '关闭' : 'Close', style: 'cancel' },
                      {
                        text: isUiZh ? '查看已保存' : 'View saved',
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
                if (!sessionUserId) return false;
                const row = profileDropPosts.find((p) => p.authorUserId === authorUserId);
                const nextCircled = !(row?.authorCircledByMe ?? row?.authorFollowedByMe);
                return setCircleCreatorApi(sessionUserId, authorUserId, nextCircled);
              }}
              onFollowChange={(authorUserId, following) => {
                setProfileDropPosts((prev) =>
                  prev.map((p) =>
                    p.authorUserId === authorUserId
                      ? { ...p, authorFollowedByMe: following, authorCircledByMe: following }
                      : p
                  )
                );
              }}
              onOpenReplies={(post) => setRepliesPost(post)}
              onCommentPosted={(postId) => {
                setProfileDropPosts((prev) =>
                  prev.map((p) => (p.id === postId ? { ...p, replyCount: p.replyCount + 1 } : p))
                );
              }}
              onEdit={async (postId, currentText) => {
                if (!sessionUserId) return;
                if (Platform.OS !== 'web' || typeof window === 'undefined') {
                  Alert.alert(
                    isUiZh ? '暂不支持' : 'Not supported yet',
                    isUiZh ? '当前平台请使用网页版编辑动态。' : 'Please edit this post from web for now.'
                  );
                  return;
                }
                setWebDropEdit({ postId, text: currentText || '' });
              }}
              onDelete={(postId) => {
                if (!sessionUserId) return;
                if (Platform.OS === 'web' && typeof window !== 'undefined') {
                  const ok = window.confirm(
                    isUiZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?'
                  );
                  if (!ok) return;
                  void (async () => {
                    try {
                      await deleteDropApi(sessionUserId, postId);
                      setProfileDropPosts((prev) => prev.filter((p) => p.id !== postId));
                    } catch (e) {
                      const msg = e instanceof Error ? e.message : String(e);
                      window.alert(`${isUiZh ? '删除失败' : 'Delete failed'}\n\n${msg}`);
                    }
                  })();
                  return;
                }
                Alert.alert(
                  isUiZh ? '删除动态' : 'Delete post',
                  isUiZh ? '删除后无法恢复，确定删除吗？' : 'This cannot be undone. Delete this post?',
                  [
                    { text: isUiZh ? '取消' : 'Cancel', style: 'cancel' },
                    {
                      text: isUiZh ? '删除' : 'Delete',
                      style: 'destructive',
                      onPress: () => {
                        void (async () => {
                          try {
                            await deleteDropApi(sessionUserId, postId);
                            setProfileDropPosts((prev) => prev.filter((p) => p.id !== postId));
                          } catch (e) {
                            Alert.alert(isUiZh ? '删除失败' : 'Delete failed', e instanceof Error ? e.message : String(e));
                          }
                        })();
                      },
                    },
                  ]
                );
              }}
              onJoinCircle={async (postId, circleId) => {
                if (!sessionUserId) return;
                await joinCircleFromDropApi(sessionUserId, postId, circleId);
                Alert.alert(isUiZh ? '已加入' : 'Joined', isUiZh ? '你已从动态加入该圈子。' : 'You joined this Circle from Drops.');
              }}
              onTranslate={async (_postId, text) => {
                if (!sessionUserId) return;
                const out = await translateText(sessionUserId, text, 'en');
                setTranslationPanel({
                  originalText: text,
                  translatedText: out.translatedText,
                  languageLabel: isUiZh ? '中文' : 'English',
                });
              }}
              onOpenCreator={(authorUserId) => {
                if (authorUserId === targetUserId) return;
                setNestedProfileUserId(authorUserId);
              }}
            />
          )}
        />
      ) : profile ? (
        <ScrollView
          style={[styles.scrollFlex, { backgroundColor: dropsSurfaceBg }]}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollBody,
            { backgroundColor: dropsSurfaceBg, paddingHorizontal: 0, flexGrow: 1, paddingBottom: contentBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {profileListHeader}
          <View style={[styles.content, styles.tabPanelWrap, { backgroundColor: dropsSurfaceBg }]}>
            {activeProfileTab === 'info' ? renderInfoTab() : null}
            {activeProfileTab === 'notes' ? renderNotesTab() : null}
            {activeProfileTab === 'status' ? renderStatusTab() : null}
          </View>
          {!profile.isSelf && !overflowMenuOpenRef ? (
            <View style={[styles.content, { backgroundColor: dropsSurfaceBg }]}>
              <Pressable
                onPress={() => openPeerOverflow()}
                style={({ pressed }) => [styles.inlineMore, { opacity: pressed ? 0.75 : 1 }]}
              >
                <MoreHorizontal size={22} color={muted} strokeWidth={2} />
                <Text style={[styles.inlineMoreText, { color: muted }]}>More options</Text>
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      ) : null}
      {profile ? (
        <View style={styles.profileBottomNavWrap} pointerEvents="box-none">
          <BlurChrome
            intensity={theme.navBlurIntensity}
            tint={theme.navTint}
            style={[
              styles.profileBottomNav,
              {
                paddingBottom: bottomNavGap,
                backgroundColor: 'rgba(255, 255, 255, 0.86)',
                borderColor: theme.navBorder,
              },
            ]}
          >
            <View style={styles.profileBottomNavInner}>
              {([
                { key: 'drops', label: 'Drops', Icon: MessageCircle },
                { key: 'info', label: 'Info', Icon: CircleHelp },
                { key: 'notes', label: 'Notes', Icon: StickyNote },
                { key: 'status', label: 'Status', Icon: CircleDashed },
              ] as const).map(({ key, label, Icon }) => {
                const active = activeProfileTab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setActiveProfileTab(key)}
                    style={({ pressed }) => [styles.profileBottomNavItem, pressed && { opacity: 0.84 }]}
                  >
                    <View style={[styles.profileBottomNavIconWrap, active && { backgroundColor: theme.accentSoft }]}>
                      <Icon size={17} color={active ? theme.accent : theme.navIconMuted} strokeWidth={2.2} />
                    </View>
                    <Text style={[styles.profileBottomNavLabel, { color: active ? theme.accent : theme.navIconMuted }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </BlurChrome>
        </View>
      ) : null}
      {!profile?.isSelf ? (
      <UserProfileOverflowMenu
        visible={overflowMenuVisible}
        darkMode={darkMode}
        onClose={() => setOverflowMenuVisible(false)}
        onAutoDelete={() => handleAutoDeletePicker()}
        onBlockUser={() => runBlock()}
        onEditContact={() => openEditContactFlow()}
        onDeleteContact={() => runDeleteContactFromMenu()}
        onSendGift={() => handleSendGift()}
        onStartSecretChat={() => handleSecretChat()}
        onDisableSharing={() => handleDisableSharingToggle()}
        onAddToHomeScreen={() => handleAddToHome()}
        onReportUser={() => openReportFlow()}
      />
      ) : null}
      <Modal visible={!!repliesPost} animationType="slide" onRequestClose={() => setRepliesPost(null)}>
        {repliesPost && sessionUserId ? (
          <RepliesScreen
            postId={repliesPost.id}
            targetUsername={repliesPost.authorName.replace(/\s+/g, '_').toLowerCase()}
            userId={sessionUserId}
            viewerAvatarUrl={viewerAvatarUrl}
            viewerDisplayName={viewerDisplayName}
            onClose={() => setRepliesPost(null)}
            onReplied={() => {
              setProfileDropPosts((prev) =>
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
        languageLabel={translationPanel?.languageLabel || (isUiZh ? '中文' : 'English')}
        onClose={() => setTranslationPanel(null)}
      />
      <DropEditTextModal
        visible={webDropEdit !== null}
        initialText={webDropEdit?.text ?? ''}
        title={isUiZh ? '编辑动态内容' : 'Edit your drop'}
        saveLabel={isUiZh ? '保存' : 'Save'}
        cancelLabel={isUiZh ? '取消' : 'Cancel'}
        emptyError={isUiZh ? '无法保存：内容不能为空。' : 'Unable to save: post text cannot be empty.'}
        onClose={() => setWebDropEdit(null)}
        onSave={async (trimmed) => {
          if (!webDropEdit || !sessionUserId) return;
          try {
            await editDropApi(sessionUserId, webDropEdit.postId, trimmed);
            const pid = webDropEdit.postId;
            setProfileDropPosts((prev) =>
              prev.map((p) => (p.id === pid ? { ...p, text: trimmed, originalText: trimmed } : p))
            );
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            window.alert(`${isUiZh ? '编辑失败' : 'Edit failed'}\n\n${msg}`);
            throw e;
          }
        }}
      />
      {nestedProfileUserId ? (
        <React.Suspense fallback={null}>
          <UserProfileModalLazy
            visible
            sessionUserId={sessionUserId}
            targetUserId={nestedProfileUserId}
            darkMode={darkMode}
            onClose={() => setNestedProfileUserId(null)}
            onOpenDirectMessage={
              onOpenDirectMessage
                ? (peerUserId) => {
                    onOpenDirectMessage(peerUserId);
                    setNestedProfileUserId(null);
                  }
                : undefined
            }
            onOpenAccountShare={onOpenAccountShare}
            onOpenReportUser={onOpenReportUser}
            onOpenEditContact={onOpenEditContact}
          />
        </React.Suspense>
      ) : null}
    <Modal visible={followsOpen} transparent animationType="fade" onRequestClose={() => setFollowsOpen(false)}>
      <View style={styles.followsModalRoot}>
        <Pressable
          style={styles.followsBackdrop}
          onPress={() => setFollowsOpen(false)}
          accessibilityLabel="Close circles list"
        />
        <View style={[styles.followsCard, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.followsTabs}>
            <Pressable
              onPress={() => setFollowsMode('following')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'following' && { backgroundColor: accentSoft, borderColor: accentText },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'following' ? accentText : muted }]}>
                Circling
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFollowsMode('followers')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'followers' && { backgroundColor: accentSoft, borderColor: accentText },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'followers' ? accentText : muted }]}>
                Circled By
              </Text>
            </Pressable>
          </View>
          {followsLoading ? (
            <View style={styles.followsBusy}>
              <ActivityIndicator color={accentText} />
            </View>
          ) : followsErr ? (
            <Text style={[styles.followsErr, { color: '#ef4444' }]}>{followsErr}</Text>
          ) : followRows.length === 0 ? (
            <Text style={[styles.followsEmpty, { color: muted }]}>No people yet.</Text>
          ) : (
            <ScrollView style={styles.followsList} contentContainerStyle={styles.followsListInner}>
              {followRows.map((u) => {
                const av = avatarStyleForGender(u.gender);
                return (
                  <View key={`${u.peerUserId}-${u.sinceAt}`} style={[styles.followsRow, { borderColor: border }]}>
                    {u.avatarUrl ? (
                      <Image source={{ uri: u.avatarUrl }} style={styles.followsAvatar} />
                    ) : (
                      <View style={[styles.followsAvatar, { backgroundColor: av.bg }]}>
                        <Text style={[styles.followsAvatarText, { color: av.fg }]}>
                          {(u.displayName.trim().slice(0, 1) || '?').toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <View style={styles.followsMeta}>
                      <Text style={[styles.followsName, { color: text }]} numberOfLines={1}>
                        {u.displayName}
                      </Text>
                      <Text style={[styles.followsCircleId, { color: muted }]} numberOfLines={1}>
                        {u.circleId || 'No Circle ID'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        if (!onOpenDirectMessage) return;
                        onOpenDirectMessage(u.peerUserId);
                        onAfterOpenDm?.();
                        setFollowsOpen(false);
                      }}
                      disabled={!onOpenDirectMessage}
                      style={({ pressed }) => [
                        styles.followsMessageBtn,
                        {
                          borderColor: border,
                          backgroundColor: accentSoft,
                          opacity: !onOpenDirectMessage ? 0.45 : pressed ? 0.86 : 1,
                        },
                      ]}
                    >
                      <Text style={[styles.followsMessageBtnText, { color: accentText }]}>Message</Text>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrollFlex: {
    flex: 1,
    ...Platform.select({
      web: { minHeight: 0 } as const,
      default: {},
    }),
  },
  scrollBody: {
    paddingBottom: 28,
    flexGrow: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  centerPad: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  muted: {
    fontSize: 14,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
  },
  hero: {
    alignItems: 'center',
    paddingBottom: 20,
    ...Platform.select({
      web: { overflow: 'visible' } as const,
      default: {},
    }),
  },
  coverBleed: {
    alignSelf: 'stretch',
    marginHorizontal: -16,
    height: 112,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    overflow: 'hidden',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  coverPlaceholder: {
    flex: 1,
    width: '100%',
  },
  avatarImgOnCover: {
    width: AV,
    height: AV,
    borderRadius: AV / 2,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(15,23,42,0.18)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  avatarPhOnCover: {
    width: AV,
    height: AV,
    borderRadius: AV / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.95)',
    zIndex: 1,
    ...Platform.select({
      web: { boxShadow: '0 4px 14px rgba(15,23,42,0.18)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 4,
      },
    }),
  },
  avatarPhText: {
    fontSize: 32,
    fontWeight: '700',
  },
  displayName: {
    marginTop: 10,
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    alignSelf: 'stretch',
    letterSpacing: 0.15,
  },
  followCountsRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  followCountItem: {
    alignItems: 'center',
    minWidth: 76,
  },
  followCountValue: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 19,
  },
  followCountLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 14,
  },
  followCountDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 0.8,
  },
  followsModalRoot: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingBottom: 18,
  },
  followsBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.46)',
  },
  followsCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 460,
    maxHeight: '72%',
    overflow: 'hidden',
  },
  followsTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
  },
  followsTabBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  followsTabText: {
    fontSize: 12,
    fontWeight: '800',
  },
  followsBusy: {
    minHeight: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followsErr: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  followsEmpty: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  followsList: {
    minHeight: 120,
  },
  followsListInner: {
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
  followsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  followsAvatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#cbd5e1',
    overflow: 'hidden',
  },
  followsAvatarText: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 34,
  },
  followsMeta: {
    flex: 1,
    minWidth: 0,
  },
  followsName: {
    fontSize: 14,
    fontWeight: '700',
  },
  followsCircleId: {
    marginTop: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  followsMessageBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  followsMessageBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  avatarRing: {
    position: 'relative',
    zIndex: 2,
    alignSelf: 'center',
  },
  avatarOnlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 6,
    borderWidth: 2,
  },
  statusLineSingle: {
    marginTop: 6,
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 18,
    alignSelf: 'stretch',
  },
  statusRowWithChevron: {
    marginTop: 6,
    alignSelf: 'stretch',
    position: 'relative',
    minHeight: 20,
    justifyContent: 'center',
  },
  statusLineInRow: {
    alignSelf: 'stretch',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
    paddingHorizontal: 36,
  },
  statusChevronBtn: {
    position: 'absolute',
    right: 0,
    top: 0,
    paddingVertical: 1,
    paddingHorizontal: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
    overflow: 'hidden',
    minHeight: 52,
    ...Platform.select({
      web: { boxShadow: '0 1px 2px rgba(15,23,42,0.06)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
      },
    }),
  },
  actionBarCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 2,
    gap: 3,
  },
  actionBarVsep: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 1,
  },
  actionLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  profileFeedContent: {
    paddingBottom: 56,
  },
  tabPanelWrap: {
    paddingTop: 6,
  },
  statusTabWrap: {
    gap: 10,
  },
  tabPanelCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 6,
  },
  tabPanelTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 2,
  },
  tabPanelRowLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
    textTransform: 'uppercase',
  },
  tabPanelRowValue: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  tabPanelSubtle: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
  tabPanelBullet: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  tabPanelBusy: {
    paddingVertical: 10,
    alignItems: 'flex-start',
  },
  tabPanelNoteBody: {
    minHeight: 48,
  },
  tabPanelActionBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  tabPanelActionText: {
    fontSize: 12,
    fontWeight: '800',
  },
  weekBars: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 5,
    minHeight: 30,
  },
  weekBar: {
    width: 12,
    borderRadius: 4,
  },
  personaChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  personaChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  personaChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  reputationRow: {
    marginTop: 10,
    flexDirection: 'row',
    gap: 8,
  },
  reputationTile: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  reputationValue: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 22,
  },
  reputationLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  reviewRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  reviewAuthor: {
    fontSize: 13,
    fontWeight: '800',
  },
  reviewMeta: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
  },
  reviewBody: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  ratingPickerRow: {
    marginTop: 2,
    marginBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingStarBtn: {
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  ratingStarText: {
    fontSize: 26,
    lineHeight: 28,
    fontWeight: '700',
  },
  reviewInput: {
    minHeight: 92,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    textAlignVertical: 'top',
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '500',
  },
  submitReviewBtn: {
    marginTop: 10,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitReviewBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.12,
  },
  profileBottomNavWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    pointerEvents: 'box-none',
  },
  profileBottomNav: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingTop: 5,
    minHeight: 58,
    marginBottom: 8,
    ...Platform.select({
      web: { boxShadow: '0 12px 34px rgba(2,6,23,0.16)', backdropFilter: 'blur(18px) saturate(140%)' },
      ios: { boxShadow: '0 12px 28px rgba(2,6,23,0.16)' },
      android: { elevation: 10 },
      default: {},
    }),
  },
  profileBottomNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  profileBottomNavItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  profileBottomNavIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileBottomNavLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.12,
  },
  profileDropsEmptyWrap: {
    paddingHorizontal: 12,
    paddingVertical: 28,
    alignItems: 'center',
  },
  profileDropsEmptyInner: {
    alignItems: 'center',
    gap: 12,
    maxWidth: 340,
  },
  profileDropsEmptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  profileDropsEmptySub: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
  profileDropsEmptyBody: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  inlineMore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  inlineMoreText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
