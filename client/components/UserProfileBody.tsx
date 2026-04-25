import * as Clipboard from 'expo-clipboard';
import {
  Bell,
  BellOff,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  MoreHorizontal,
  Phone,
  UserPlus,
  Video,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { io, type Socket } from 'socket.io-client';

import { UserProfileOverflowMenu } from './UserProfileOverflowMenu';

import {
  blockUserApi,
  fetchUserProfileFollowsApi,
  fetchDmPrefsApi,
  fetchUserProfileDropsApi,
  fetchUserPublicProfileApi,
  openDmApi,
  postDmGiftApi,
  postDmPrefsApi,
  postDmSecretChatApi,
  type ProfileFollowUser,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { hasRealtimeVoiceWorkerUrl } from '../lib/realtimeVoiceApi';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { mapDropPost, setCircleCreatorApi, type DropPost } from '../lib/dropsApi';
import {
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

export type UserProfileBodyProps = {
  sessionUserId: string | null;
  targetUserId: string | null;
  darkMode?: boolean;
  /** Parent can wire the header overflow button to the same menu as the old in-body “More”. */
  overflowMenuOpenRef?: React.MutableRefObject<(() => void) | null>;
  onToggleTheme?: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  onAfterOpenDm?: () => void;
  onInviteVoiceCall?: (ctx: { peerUserId: string; displayName: string }) => void;
  /** Opens full-screen share page with profile URL + QR (web updates URL when provided). */
  onOpenAccountShare?: (userId: string) => void;
  /** Dedicated in-app report flow (full screen). */
  onOpenReportUser?: (userId: string) => void;
  /** Edit local private contact note (full screen). */
  onOpenEditContact?: (userId: string) => void;
};

function asDropRow(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

/** Image / poster URL for profile strip (column + payload fallbacks). */
function profileDropPosterUri(post: DropPost): string {
  const direct = post.imageUrl?.trim();
  if (direct) return direct;
  const p = post.payload;
  if (!p || typeof p !== 'object') return '';
  const rec = p as Record<string, unknown>;
  const scalarKeys = [
    'thumbnailUrl',
    'posterUrl',
    'previewUrl',
    'coverUrl',
    'thumbUrl',
    'heroImage',
    'ogImage',
    'imageUrl',
  ] as const;
  for (const k of scalarKeys) {
    const v = rec[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  const urls = rec.imageUrls;
  if (Array.isArray(urls)) {
    for (const u of urls) {
      if (typeof u === 'string' && u.trim()) return u.trim();
    }
  }
  const imgs = rec.images;
  if (Array.isArray(imgs)) {
    for (const u of imgs) {
      if (typeof u === 'string' && u.trim()) return u.trim();
      if (u && typeof u === 'object' && typeof (u as { url?: unknown }).url === 'string') {
        const s = String((u as { url: string }).url).trim();
        if (s) return s;
      }
    }
  }
  return '';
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
}: UserProfileBodyProps) {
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

  const bg = darkMode ? '#0f172a' : '#f5f5f5';
  const surface = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.22)' : 'rgba(0, 0, 0, 0.06)';
  const iconStroke = darkMode ? '#e2e8f0' : '#0f172a';
  const accentSoft = darkMode ? 'rgba(56, 189, 248, 0.22)' : '#e0f2fe';
  const accentText = darkMode ? '#7dd3fc' : '#0369a1';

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

  const onCall = useCallback(() => {
    if (!onInviteVoiceCall || !targetUserId || !profile || profile.isSelf) {
      Alert.alert('Call', 'Voice calls are not available here.');
      return;
    }
    if (!hasRealtimeVoiceWorkerUrl()) {
      Alert.alert(
        'Voice calls',
        'Live voice uses WebRTC via your Cloudflare Worker. Add EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to client/.env (see client/.env.example), restart Expo, and use a dev build on device for best results.'
      );
      return;
    }
    onInviteVoiceCall({
      peerUserId: targetUserId,
      displayName: profile.displayName || 'Circle member',
    });
  }, [onInviteVoiceCall, targetUserId, profile]);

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

  const renderPostedDrops = () => {
    const zh = (profile?.preferredLanguage || '').toLowerCase().startsWith('zh');
    if (dropsLoading) {
      return (
        <View style={styles.mediaStripPad}>
          <ActivityIndicator color={accentText} />
          <Text style={[styles.mediaStripStatus, { color: muted }]}>{zh ? '加载动态中…' : 'Loading drops…'}</Text>
        </View>
      );
    }
    if (dropsError) {
      return (
        <View style={styles.mediaStripPad}>
          <Text style={[styles.mediaStripStatus, { color: muted }]}>{dropsError}</Text>
        </View>
      );
    }
    const posts = drops
      .map((raw) => mapDropPost(asDropRow(raw)))
      .filter((p) => Boolean(p.id));
    if (!posts.length) {
      const emptyLabel = profile?.isSelf
        ? zh
          ? '你还没有发布过动态。'
          : "You haven't posted any drops yet."
        : zh
          ? '暂无可见动态。'
          : 'No drops to show yet.';
      return (
        <View style={styles.mediaStripPad}>
          <Text style={[styles.mediaStripStatus, { color: muted }]}>{emptyLabel}</Text>
        </View>
      );
    }
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mediaStripInner}
      >
        {posts.map((post) => {
          const posterUri = profileDropPosterUri(post);
          const videoUrl = post.videoUrl?.trim() || '';
          const body = (post.text || post.originalText || '').trim();
          const circleTitle = post.circleTitle?.trim() || '';
          const postType = post.postType || 'text';

          const textPreview = (() => {
            if (body) return body.length > 140 ? `${body.slice(0, 139)}…` : body;
            if (postType === 'poll') return zh ? '投票' : 'Poll';
            if (postType === 'link') return zh ? '链接' : 'Link';
            if (postType === 'carousel') return zh ? '图片集' : 'Photos';
            if (postType === 'video') return zh ? '视频动态' : 'Video';
            if (postType === 'question') return zh ? '提问' : 'Question';
            return zh ? '动态' : 'Drop';
          })();

          return (
            <View key={post.id} style={[styles.mediaThumbWrap, { borderColor: border, backgroundColor: surface }]}>
              {posterUri ? (
                <View style={styles.mediaThumb}>
                  <Image source={{ uri: posterUri }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
                  {videoUrl ? (
                    <View style={styles.videoThumbOverlay} pointerEvents="none">
                      <Video color="#ffffff" size={22} strokeWidth={2.2} />
                    </View>
                  ) : null}
                </View>
              ) : videoUrl ? (
                <View
                  style={[
                    styles.mediaThumb,
                    styles.dropTextThumb,
                    { backgroundColor: darkMode ? '#1e293b' : '#f1f5f9' },
                  ]}
                >
                  <View style={styles.videoStripBadge} pointerEvents="none">
                    <Video color={accentText} size={16} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.dropThumbText, { color: text }]} numberOfLines={4}>
                    {textPreview}
                  </Text>
                  {circleTitle ? (
                    <Text style={[styles.dropThumbCircle, { color: muted }]} numberOfLines={1}>
                      {circleTitle}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <View
                  style={[
                    styles.mediaThumb,
                    styles.dropTextThumb,
                    { backgroundColor: darkMode ? '#1e293b' : '#f1f5f9' },
                  ]}
                >
                  <Text style={[styles.dropThumbText, { color: text }]} numberOfLines={4}>
                    {textPreview}
                  </Text>
                  {circleTitle ? (
                    <Text style={[styles.dropThumbCircle, { color: muted }]} numberOfLines={1}>
                      {circleTitle}
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <>
    <ScrollView
      style={styles.scrollFlex}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.scrollBody, { backgroundColor: bg }]}
      showsVerticalScrollIndicator={false}
    >
      {loading ? (
        <View style={styles.centerPad}>
          <ActivityIndicator size="large" color={accentText} />
          <Text style={[styles.muted, { color: muted, marginTop: 12 }]}>Loading profile…</Text>
        </View>
      ) : err ? (
        <View style={styles.centerPad}>
          <Text
            style={[styles.errorText, { color: darkMode ? '#fecaca' : '#b91c1c' }]}
            selectable
          >
            {err === 'not_found' ? 'This profile is hidden or not available.' : err}
          </Text>
        </View>
      ) : profile ? (
        <View style={styles.content}>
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
                onPress={() => Alert.alert('Video', 'Coming soon.')}
                style={({ pressed }) => [styles.actionBarCell, { opacity: pressed ? 0.88 : 1 }]}
              >
                <Video size={18} color={iconStroke} strokeWidth={2} />
                <Text style={[styles.actionLabel, { color: text }]}>Video</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.sharedSection}>
            <View style={[styles.sharedPill, { backgroundColor: accentSoft }]}>
              <Text style={[styles.sharedPillText, { color: accentText }]}>Drops</Text>
            </View>
            {renderPostedDrops()}
          </View>

          {!profile.isSelf && !overflowMenuOpenRef ? (
            <Pressable
              onPress={() => openPeerOverflow()}
              style={({ pressed }) => [styles.inlineMore, { opacity: pressed ? 0.75 : 1 }]}
            >
              <MoreHorizontal size={22} color={muted} strokeWidth={2} />
              <Text style={[styles.inlineMoreText, { color: muted }]}>More options</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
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
    paddingTop: 4,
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
    paddingBottom: 16,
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
  sharedSection: {
    marginTop: 8,
    marginBottom: 8,
  },
  sharedPill: {
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 12,
  },
  sharedPillText: {
    fontSize: 14,
    fontWeight: '800',
  },
  mediaStripPad: {
    paddingVertical: 20,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  mediaStripStatus: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 20,
  },
  mediaStripInner: {
    gap: 10,
    paddingBottom: 4,
  },
  mediaThumbWrap: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  mediaThumb: {
    width: 88,
    height: 96,
    position: 'relative',
    overflow: 'hidden',
  },
  videoThumbOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  dropTextThumb: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    justifyContent: 'flex-start',
  },
  dropThumbText: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  dropThumbCircle: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: '600',
  },
  dropThumbMeta: {
    fontSize: 10,
    fontWeight: '700',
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
