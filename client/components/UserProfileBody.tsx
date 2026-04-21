import * as Clipboard from 'expo-clipboard';
import {
  Bell,
  BellOff,
  MessageCircle,
  MoreHorizontal,
  Phone,
  QrCode,
  UserPlus,
  Video,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
  fetchDmPrefsApi,
  fetchUserProfileDropsApi,
  fetchUserPublicProfileApi,
  openDmApi,
  postDmGiftApi,
  postDmPrefsApi,
  postDmSecretChatApi,
  type PublicUserProfile,
} from '../lib/circleSpacesApi';
import { hasRealtimeVoiceWorkerUrl } from '../lib/realtimeVoiceApi';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { setCircleCreatorApi } from '../lib/dropsApi';
import {
  getDmAutoDeletePref,
  getDisableSharingPref,
  setDmAutoDeletePref,
  setDisableSharingPref,
  type DmAutoDeletePref,
} from '../lib/contactDmPrefs';
import { avatarStyleForGender } from '../lib/userGender';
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

const AV = 100;
/** Treat as “online” when we have a fresh server timestamp (profile views also refresh last_profile_active_at). */
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

function formatJoinedLine(profile: PublicUserProfile): string | null {
  if (profile.joinedAt <= 0) return null;
  const d = new Date(profile.joinedAt);
  return `joined ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function presenceMeta(
  profile: PublicUserProfile,
  nowMs: number
): { online: boolean; label: string | null } {
  const a = profile.activity;
  if (a && a.lastActiveAt > 0) {
    const online = nowMs - a.lastActiveAt < ONLINE_WINDOW_MS;
    if (online) return { online: true, label: 'online' };
    const d = new Date(a.lastActiveAt);
    const date = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return { online: false, label: `last seen ${date} at ${time}` };
  }
  if (a?.activeToday) return { online: false, label: 'last seen today' };
  return { online: false, label: null };
}

/**
 * Shared profile content (load + layout) for {@link UserProfileModal} and {@link UserProfileScreen}.
 * Flat “Telegram-style” layout: avatar, status, four actions, username card, Circle me CTA, shared media.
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
  const [dropsLoaded, setDropsLoaded] = useState(false);
  const [dropsError, setDropsError] = useState<string | null>(null);
  const [circleBusy, setCircleBusy] = useState(false);
  const [overflowMenuVisible, setOverflowMenuVisible] = useState(false);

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
      setDropsLoaded(false);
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
    if (!sessionUserId || !targetUserId || dropsLoaded || dropsLoading) return;
    let cancelled = false;
    (async () => {
      setDropsLoading(true);
      setDropsError(null);
      try {
        const items = await fetchUserProfileDropsApi(sessionUserId, targetUserId, 30);
        if (!cancelled) {
          setDrops(items);
          setDropsLoaded(true);
          setDropsError(null);
        }
      } catch {
        if (!cancelled) {
          setDrops([]);
          setDropsLoaded(true);
          setDropsError('Could not load shared media. You can try again later.');
        }
      } finally {
        if (!cancelled) setDropsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, targetUserId, dropsLoaded, dropsLoading]);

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

  const mediaDrops = useMemo(() => {
    return drops.filter((row) => {
      const r = row as Record<string, unknown>;
      return Boolean(r.imageUrl || r.videoUrl);
    });
  }, [drops]);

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

  const presence = profile ? presenceMeta(profile, Date.now()) : { online: false, label: null as string | null };
  const joinedLine = profile ? formatJoinedLine(profile) : null;
  const statusSubtitle = useMemo(() => {
    if (!profile) return '';
    if (profile.isSelf) {
      return joinedLine || 'You';
    }
    const bits: string[] = [];
    if (presence.label) bits.push(presence.label);
    if (joinedLine) bits.push(joinedLine);
    return bits.join(' · ');
  }, [profile, presence.label, joinedLine]);

  const renderSharedMedia = () => {
    if (dropsLoading) {
      return (
        <View style={styles.mediaStripPad}>
          <ActivityIndicator color={accentText} />
          <Text style={[styles.mediaStripStatus, { color: muted }]}>Loading shared media…</Text>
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
    if (!mediaDrops.length) {
      return (
        <View style={styles.mediaStripPad}>
          <Text style={[styles.mediaStripStatus, { color: muted }]}>
            No shared photos or videos yet.
          </Text>
        </View>
      );
    }
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.mediaStripInner}
      >
        {mediaDrops.map((row, idx) => {
          const r = row as Record<string, unknown>;
          const key = String(r.id ?? idx);
          return (
            <View key={key} style={[styles.mediaThumbWrap, { borderColor: border, backgroundColor: surface }]}>
              {r.imageUrl ? (
                <Image source={{ uri: String(r.imageUrl) }} style={styles.mediaThumb} resizeMode="cover" />
              ) : (
                <View style={[styles.mediaThumb, { backgroundColor: darkMode ? '#334155' : '#e2e8f0' }]} />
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
            <View style={styles.avatarRing}>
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
            <Text style={[styles.displayName, { color: text }]} numberOfLines={2}>
              {profile.displayName}
            </Text>
            {profile.stats ? (
              <View style={styles.followCountsRow}>
                <View style={styles.followCountItem}>
                  <Text style={[styles.followCountValue, { color: text }]}>
                    {Math.max(0, Math.floor(Number(profile.stats.followingCount || 0)))}
                  </Text>
                  <Text style={[styles.followCountLabel, { color: muted }]}>Circling</Text>
                </View>
                <View style={[styles.followCountDivider, { backgroundColor: border }]} />
                <View style={styles.followCountItem}>
                  <Text style={[styles.followCountValue, { color: text }]}>
                    {Math.max(0, Math.floor(Number(profile.stats.followersCount || 0)))}
                  </Text>
                  <Text style={[styles.followCountLabel, { color: muted }]}>Circled By</Text>
                </View>
              </View>
            ) : null}
            {profile.isSelf ? (
              joinedLine ? (
                <View style={styles.statusRow}>
                  <Text style={[styles.statusLeft, { color: muted }]} numberOfLines={2}>
                    You
                  </Text>
                  <Text style={[styles.statusRight, { color: muted }]} numberOfLines={2}>
                    {joinedLine}
                  </Text>
                </View>
              ) : (
                <Text style={[styles.statusLineSingle, { color: muted }]} numberOfLines={2}>
                  You
                </Text>
              )
            ) : presence.label ? (
              <View style={styles.statusRow}>
                <Text
                  style={[
                    styles.statusLeft,
                    {
                      color: presence.online ? (darkMode ? '#86efac' : '#15803d') : muted,
                      fontWeight: presence.online ? '700' : '500',
                    },
                  ]}
                  numberOfLines={2}
                >
                  {presence.label}
                </Text>
                {joinedLine ? (
                  <Text style={[styles.statusRight, { color: muted }]} numberOfLines={2}>
                    {joinedLine}
                  </Text>
                ) : null}
              </View>
            ) : joinedLine ? (
              <Text style={[styles.statusLineSingle, { color: muted }]} numberOfLines={2}>
                {joinedLine}
              </Text>
            ) : (
              <Text style={[styles.statusLineSingle, { color: muted }]} numberOfLines={2}>
                Circle member
              </Text>
            )}
          </View>

          {!profile.isSelf ? (
            <View style={styles.actionsRow}>
              <Pressable
                onPress={() => void onMessage()}
                disabled={openingDm || !onOpenDirectMessage}
                style={({ pressed }) => [
                  styles.actionTile,
                  {
                    borderColor: border,
                    backgroundColor: surface,
                    opacity: openingDm ? 0.65 : pressed ? 0.92 : !onOpenDirectMessage ? 0.45 : 1,
                  },
                ]}
              >
                {openingDm ? (
                  <ActivityIndicator color={iconStroke} />
                ) : (
                  <>
                    <MessageCircle size={22} color={iconStroke} strokeWidth={2} />
                    <Text style={[styles.actionLabel, { color: text }]}>Message</Text>
                  </>
                )}
              </Pressable>
              <Pressable
                onPress={onToggleDmMute}
                style={({ pressed }) => [
                  styles.actionTile,
                  {
                    borderColor: border,
                    backgroundColor: surface,
                    opacity: pressed ? 0.92 : 1,
                  },
                  isDmMuted && { borderColor: accentText, backgroundColor: accentSoft },
                ]}
              >
                {isDmMuted ? (
                  <BellOff size={22} color={iconStroke} strokeWidth={2} />
                ) : (
                  <Bell size={22} color={iconStroke} strokeWidth={2} />
                )}
                <Text style={[styles.actionLabel, { color: text }]}>{isDmMuted ? 'Unmute' : 'Mute'}</Text>
              </Pressable>
              <Pressable
                onPress={() => onCall()}
                style={({ pressed }) => [
                  styles.actionTile,
                  { borderColor: border, backgroundColor: surface, opacity: pressed ? 0.92 : 1 },
                ]}
              >
                <Phone size={22} color={iconStroke} strokeWidth={2} />
                <Text style={[styles.actionLabel, { color: text }]}>Call</Text>
              </Pressable>
              <Pressable
                onPress={() => Alert.alert('Video', 'Coming soon.')}
                style={({ pressed }) => [
                  styles.actionTile,
                  { borderColor: border, backgroundColor: surface, opacity: pressed ? 0.92 : 1 },
                ]}
              >
                <Video size={22} color={iconStroke} strokeWidth={2} />
                <Text style={[styles.actionLabel, { color: text }]}>Video</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={[styles.infoCard, { borderColor: border, backgroundColor: surface }]}>
            <View style={styles.usernameRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.usernameAt, { color: text }]} numberOfLines={1} selectable>
                  @{profile.circleId?.trim() || 'circle'}
                </Text>
                <Text style={[styles.usernameMeta, { color: muted }]}>Username</Text>
              </View>
              <Pressable
                onPress={onOpenShareOrCopy}
                style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={onOpenAccountShare ? 'Profile link and QR code' : 'Copy username'}
              >
                <QrCode color={iconStroke} size={24} strokeWidth={2} />
              </Pressable>
            </View>
          </View>

          {!profile.isSelf ? (
            <Pressable
              onPress={() => void onToggleCircle()}
              disabled={circleBusy}
              accessibilityRole="button"
              accessibilityLabel={profile.isFollowing ? 'Uncircle me' : 'Circle me'}
              style={({ pressed }) => [
                styles.infoCard,
                styles.circleCtaButton,
                {
                  borderColor: border,
                  backgroundColor: profile.isFollowing ? surface : accentText,
                  opacity: circleBusy ? 0.65 : pressed ? 0.92 : 1,
                },
              ]}
            >
              <UserPlus size={22} color={profile.isFollowing ? iconStroke : '#ffffff'} strokeWidth={2} />
              <Text style={[styles.addContactsText, { color: profile.isFollowing ? text : '#ffffff' }]}>
                {profile.isFollowing ? 'Uncircle me' : 'Circle me'}
              </Text>
            </Pressable>
          ) : null}

          {dropsLoaded || dropsLoading ? (
            <View style={styles.sharedSection}>
              <View style={[styles.sharedPill, { backgroundColor: accentSoft }]}>
                <Text style={[styles.sharedPillText, { color: accentText }]}>Shared Media</Text>
              </View>
              {renderSharedMedia()}
            </View>
          ) : null}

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
    </>
  );
}

const styles = StyleSheet.create({
  scrollBody: {
    paddingBottom: 32,
    flexGrow: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 8,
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
  },
  coverBleed: {
    alignSelf: 'stretch',
    marginHorizontal: -16,
    marginTop: -8,
    height: 148,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    overflow: 'hidden',
    marginBottom: -46,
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
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.95)',
    marginTop: 0,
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
    borderWidth: 3,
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
    fontSize: 38,
    fontWeight: '800',
  },
  displayName: {
    marginTop: 14,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    alignSelf: 'stretch',
  },
  followCountsRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  followCountItem: {
    alignItems: 'center',
    minWidth: 84,
  },
  followCountValue: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
  },
  followCountLabel: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  followCountDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 0.8,
  },
  avatarRing: {
    position: 'relative',
  },
  avatarOnlineDot: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  statusRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 6,
    width: '100%',
  },
  statusLeft: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'left',
    lineHeight: 20,
  },
  statusRight: {
    flexShrink: 0,
    maxWidth: '50%',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'right',
    lineHeight: 20,
  },
  statusLineSingle: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    alignSelf: 'stretch',
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  actionTile: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
    ...Platform.select({
      web: { boxShadow: '0 1px 3px rgba(0,0,0,0.06)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 3,
        elevation: 2,
      },
    }),
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  infoCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
    ...Platform.select({
      web: { boxShadow: '0 1px 3px rgba(0,0,0,0.05)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
      },
    }),
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  usernameAt: {
    fontSize: 18,
    fontWeight: '800',
  },
  usernameMeta: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '500',
  },
  iconBtn: {
    padding: 8,
  },
  circleCtaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    minHeight: 52,
  },
  addContactsText: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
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
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  mediaThumb: {
    width: 88,
    height: 96,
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
