import { Bell, Bookmark, ChevronRight, Flag, HardDrive, KeyRound, Moon, Shield, Sun, Trash2, Users } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Modal,
} from 'react-native';
import type { ShellTheme } from '../../lib/shellTheme';
import * as ImagePicker from 'expo-image-picker';
import AppUiLanguagePickerModal from '../../components/AppUiLanguagePickerModal';
import { AppPreferenceSections } from '../../components/AppPreferenceSections';
import ProfileHeader from '../../components/ProfileHeader';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  fetchAccountCenter,
  fetchActiveSessions,
  fetchSavedDrops,
  logoutAllDevices,
  updateAccountEmail,
  updateAccountPassword,
  updateAccountProfile,
  updateNotificationSettings,
  updatePrivacySettings,
  type AccountCenterSnapshot,
} from '../../lib/accountCenterApi';
import { useAuthStore, setAuthSession } from '../../hooks/useAuthStore';
import { loadStoredAuth, saveAuthBundle } from '../../lib/circleSession';
import { compressAndUploadPickedImage, pickImageAsset } from '../../lib/imageSend';
import type { AppUiLang } from '../../lib/appUiLang';
import { appUiLangToTranslationTarget } from '../../lib/appUiLang';
import { fetchSentMedia, permanentlyDeleteSentMedia, type SentMediaItem } from '../../lib/storageManagerApi';
import { fetchTranslationPrefs, saveTranslationPrefs } from '../../lib/translationPrefsApi';
import {
  fetchUserProfileFollowsApi,
  fetchUserPublicProfileApi,
  type ProfileFollowUser,
  type PublicUserProfile,
} from '../../lib/circleSpacesApi';
import EditProfileScreen from '../settings/EditProfileScreen';
import SavedDropsScreen from '../settings/SavedDropsScreen';
import PrivacySettingsScreen from '../settings/PrivacySettingsScreen';
import NotificationsScreen from '../settings/NotificationsScreen';
import AccountCenterScreen from '../settings/AccountCenterScreen';
import AdminContactScreen from '../settings/AdminContactScreen';
import AdminModerationReportsScreen from '../AdminModerationReportsScreen';
import PrivacyPolicyScreen from '../PrivacyPolicyScreen';
import StorageManagementScreen from '../settings/StorageManagementScreen';
import { fetchAdminMe } from '../../lib/adminApi';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../../lib/circlePublicLinks';
import { SAVED_DROPS_PATH } from '../../lib/chatRoute';
import { toggleDropSaveApi, type DropPost } from '../../lib/dropsApi';

type Props = { onSignOut: () => void; onOpenAdminLiveChat: () => void };

type Page =
  | 'home'
  | 'edit'
  | 'saved'
  | 'privacy'
  | 'notifications'
  | 'account'
  | 'adminContact'
  | 'adminModeration'
  | 'privacyPolicy'
  | 'storage';

const SQUIRCLE = 34;
const S_RADIUS = 7;
const YOU_ROOT_PATH = '/you';
const LEGACY_SAVED_DROPS_PATH = '/you/saveddrops';

function normalizeWebPath(pathname: string): string {
  return String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
}

function parseYouSubPage(pathname: string): Extract<Page, 'home' | 'saved'> | null {
  const path = normalizeWebPath(pathname);
  if (path === SAVED_DROPS_PATH || path === LEGACY_SAVED_DROPS_PATH) return 'saved';
  if (path === YOU_ROOT_PATH) return 'home';
  return null;
}

function pushYouPath(pathname: string) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  if (window.location.pathname === pathname) return;
  window.history.pushState({}, '', pathname);
}

function cardShadowStyle(t: ShellTheme) {
  if (t.mode === 'dark') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
      };
}

function Squircle({ backgroundColor, children }: { backgroundColor: string; children: React.ReactNode }) {
  return (
    <View style={[squircleStyles.squircle, { backgroundColor }]}>
      {children}
    </View>
  );
}

const squircleStyles = StyleSheet.create({
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default function ProfileScreen({ onSignOut, onOpenAdminLiveChat }: Props) {
  const { mode, theme, toggleTheme } = useShellTheme();
  const { t, setLang } = useAppUiLocale();
  const [appLangModalOpen, setAppLangModalOpen] = useState(false);
  const { session } = useAuthStore();
  const [page, setPage] = useState<Page>('home');
  const [snapshot, setSnapshot] = useState<AccountCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedDrops, setSavedDrops] = useState<DropPost[]>([]);
  const [savingPrivacyKey, setSavingPrivacyKey] = useState<string | null>(null);
  const [savingNotifyKey, setSavingNotifyKey] = useState<keyof AccountCenterSnapshot['notifications'] | null>(
    null
  );
  const [sessions, setSessions] = useState<Array<{ id: string; createdAt: number; expiresAt: number }>>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [mediaItems, setMediaItems] = useState<SentMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [sentMediaFetched, setSentMediaFetched] = useState(false);
  const [sentMediaError, setSentMediaError] = useState<string | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [isModerator, setIsModerator] = useState<boolean | null>(null);
  const [selfPublicProfile, setSelfPublicProfile] = useState<PublicUserProfile | null>(null);
  const [followsOpen, setFollowsOpen] = useState(false);
  const [followsMode, setFollowsMode] = useState<'following' | 'followers'>('following');
  const [followRows, setFollowRows] = useState<ProfileFollowUser[]>([]);
  const [followsLoading, setFollowsLoading] = useState(false);
  const [followsErr, setFollowsErr] = useState<string | null>(null);

  const userId = session?.userId || null;

  useEffect(() => {
    if (!userId) {
      setIsModerator(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const me = await fetchAdminMe(userId);
        if (!cancelled) setIsModerator(me != null);
      } catch {
        if (!cancelled) setIsModerator(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const refreshAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const out = await fetchAccountCenter(userId);
      setSnapshot(out);
      try {
        const prof = await fetchUserPublicProfileApi(userId, userId);
        setSelfPublicProfile(prof);
      } catch {
        setSelfPublicProfile(null);
      }
    } catch (e) {
      setError(humanizeCircleFetchError(e, t));
    } finally {
      setLoading(false);
    }
  }, [userId, t]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const loadSaved = useCallback(async () => {
    if (!userId) return;
    setSavedLoading(true);
    setSavedError(null);
    try {
      setSavedDrops(await fetchSavedDrops(userId));
    } catch (e) {
      setSavedError(humanizeCircleFetchError(e, t));
    } finally {
      setSavedLoading(false);
    }
  }, [userId, t]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const initialPage = parseYouSubPage(window.location.pathname);
    if (initialPage === 'saved') {
      setPage('saved');
      void loadSaved();
    }
  }, [loadSaved]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const next = parseYouSubPage(window.location.pathname);
      if (next === 'saved') {
        setPage('saved');
        void loadSaved();
        return;
      }
      if (next === 'home' && page === 'saved') {
        setPage('home');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [page, loadSaved]);

  useEffect(() => {
    if (page !== 'saved') return undefined;
    void loadSaved();
    const timer = setInterval(() => {
      void loadSaved();
    }, 8000);
    return () => clearInterval(timer);
  }, [page, loadSaved]);

  useEffect(() => {
    if (!followsOpen || !userId) return;
    let cancelled = false;
    setFollowsLoading(true);
    setFollowsErr(null);
    void (async () => {
      try {
        const rows = await fetchUserProfileFollowsApi(userId, userId, { mode: followsMode, limit: 80 });
        if (!cancelled) setFollowRows(rows);
      } catch (e) {
        if (!cancelled) {
          setFollowRows([]);
          setFollowsErr(humanizeCircleFetchError(e, t));
        }
      } finally {
        if (!cancelled) setFollowsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [followsOpen, followsMode, userId, t]);

  const loadSessions = useCallback(async () => {
    if (!userId) return;
    setLoadingSessions(true);
    try {
      setSessions(await fetchActiveSessions(userId));
    } catch {
      setSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  }, [userId]);

  const onPickAppUiLang = useCallback(
    async (lang: AppUiLang) => {
      await setLang(lang);
      setAppLangModalOpen(false);
      if (!userId) return;
      try {
        const cur = await fetchTranslationPrefs(userId);
        await saveTranslationPrefs(userId, {
          targetLang: appUiLangToTranslationTarget(lang),
          autoTranslateEnabled: cur.autoTranslateEnabled,
        });
      } catch (e) {
        console.warn('[app ui lang] translation prefs', e);
      }
    },
    [userId, setLang]
  );

  const reloadSentMedia = useCallback(async () => {
    if (!userId) return;
    setLoadingMedia(true);
    setSentMediaError(null);
    try {
      const list = await fetchSentMedia(userId, 'image');
      setMediaItems(list);
    } catch (e) {
      setSentMediaError(humanizeCircleFetchError(e, t));
      setMediaItems([]);
    } finally {
      setLoadingMedia(false);
      setSentMediaFetched(true);
    }
  }, [userId, t]);

  useEffect(() => {
    setSentMediaFetched(false);
    setSentMediaError(null);
    setMediaItems([]);
  }, [userId]);

  useEffect(() => {
    void reloadSentMedia();
  }, [reloadSentMedia]);

  const deleteMediaItem = useCallback(
    (item: SentMediaItem) => {
      if (!userId || deletingMediaId) return;
      Alert.alert(
        'Delete media',
        'This permanently removes this media from your chats and storage.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete permanently',
            style: 'destructive',
            onPress: () => {
              setDeletingMediaId(item.messageId);
              void permanentlyDeleteSentMedia(userId, item.messageId)
                .then(() => setMediaItems((prev) => prev.filter((m) => m.messageId !== item.messageId)))
                .catch((e) => Alert.alert('Storage', e instanceof Error ? e.message : String(e)))
                .finally(() => setDeletingMediaId(null));
            },
          },
        ]
      );
    },
    [userId, deletingMediaId]
  );

  const patchLocalSession = useCallback(
    async (next: { displayName?: string; avatarUrl?: string | null; bio?: string; email?: string | null }) => {
      if (!session) return;
      const stored = await loadStoredAuth();
      await saveAuthBundle({
        userId: session.userId,
        displayName: next.displayName ?? session.displayName,
        chatId: session.chatId,
        accessToken: session.accessToken || '',
        refreshToken: stored.refreshToken || '',
        circleId: session.circleId,
        email: next.email ?? session.email,
        isVerified: session.isVerified,
        requiresCompletion: session.requiresCompletion,
        needsOnboarding: session.needsOnboarding,
        avatarUrl: next.avatarUrl ?? session.avatarUrl ?? null,
        gender: session.gender,
        country: session.country ?? stored.country ?? null,
      });
      setAuthSession({
        ...session,
        displayName: next.displayName ?? session.displayName,
        email: next.email ?? session.email,
        avatarUrl: next.avatarUrl ?? session.avatarUrl ?? null,
      });
    },
    [session]
  );

  const onChangeAvatar = useCallback(async () => {
    if (!userId || !snapshot) return;

    const commitAvatarFromUri = async (uri: string, width: number, height: number) => {
      const uploaded = await compressAndUploadPickedImage(uri, width, height);
      const out = await updateAccountProfile(userId, {
        displayName: snapshot.user.displayName,
        bio: snapshot.user.bio || '',
        avatarUrl: uploaded.publicUrl,
        gender: snapshot.user.gender,
        profileBannerUrl: snapshot.user.profileBannerUrl ?? null,
        profileAccent: snapshot.user.profileAccent ?? null,
        profileLocation: snapshot.user.profileLocation ?? '',
        profileLanguages: snapshot.user.profileLanguages ?? '',
        profileInterests: snapshot.user.profileInterests ?? '',
        profilePurpose: snapshot.user.profilePurpose ?? '',
        profileOccupation: snapshot.user.profileOccupation ?? '',
        profileRelationship: snapshot.user.profileRelationship ?? '',
        profileWebsite: snapshot.user.profileWebsite ?? '',
      });
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              user: { ...prev.user, displayName: out.displayName, bio: out.bio, avatarUrl: out.avatarUrl },
            }
          : prev
      );
      await patchLocalSession({ displayName: out.displayName, avatarUrl: out.avatarUrl, bio: out.bio });
    };

    // Web: Alert.alert with action buttons is unreliable (non-blocking / missing UI). Open library like Settings.
    if (Platform.OS === 'web') {
      void (async () => {
        try {
          const picked = await pickImageAsset('library');
          if (!picked) return;
          await commitAvatarFromUri(picked.uri, picked.width, picked.height);
        } catch (e) {
          Alert.alert('Profile photo', e instanceof Error ? e.message : String(e));
        }
      })();
      return;
    }

    Alert.alert('Profile picture', 'Choose photo source', [
      {
        text: 'Camera',
        onPress: () => {
          void (async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) return;
            const result = await ImagePicker.launchCameraAsync({
              quality: 0.9,
              allowsEditing: true,
              aspect: [1, 1],
            });
            if (result.canceled || !result.assets[0]) return;
            const a = result.assets[0];
            await commitAvatarFromUri(a.uri, a.width || 512, a.height || 512);
          })().catch((e) => Alert.alert('Profile photo', e instanceof Error ? e.message : String(e)));
        },
      },
      {
        text: 'Gallery',
        onPress: () => {
          void (async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) return;
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.9,
              allowsEditing: true,
              aspect: [1, 1],
            });
            if (result.canceled || !result.assets[0]) return;
            const a = result.assets[0];
            await commitAvatarFromUri(a.uri, a.width || 512, a.height || 512);
          })().catch((e) => Alert.alert('Profile photo', e instanceof Error ? e.message : String(e)));
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }, [userId, snapshot, patchLocalSession]);

  const onChangeCover = useCallback(async () => {
    if (!userId || !snapshot) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Cover photo', 'Allow photo library access to choose a cover image.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.92,
        allowsEditing: true,
        aspect: [16, 9],
      });
      if (result.canceled || !result.assets[0]) return;
      const a = result.assets[0];
      const uploaded = await compressAndUploadPickedImage(
        a.uri,
        a.width || 1600,
        a.height || 900
      );
      const out = await updateAccountProfile(userId, {
        displayName: snapshot.user.displayName,
        bio: snapshot.user.bio || '',
        avatarUrl: snapshot.user.avatarUrl ?? null,
        gender: snapshot.user.gender,
        profileBannerUrl: uploaded.publicUrl,
        profileAccent: snapshot.user.profileAccent ?? null,
        profileLocation: snapshot.user.profileLocation ?? '',
        profileLanguages: snapshot.user.profileLanguages ?? '',
        profileInterests: snapshot.user.profileInterests ?? '',
        profilePurpose: snapshot.user.profilePurpose ?? '',
        profileOccupation: snapshot.user.profileOccupation ?? '',
        profileRelationship: snapshot.user.profileRelationship ?? '',
        profileWebsite: snapshot.user.profileWebsite ?? '',
      });
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                profileBannerUrl: out.profileBannerUrl ?? uploaded.publicUrl,
              },
            }
          : prev
      );
    } catch (e) {
      Alert.alert('Cover photo', e instanceof Error ? e.message : String(e));
    }
  }, [userId, snapshot]);

  const menuRows = useMemo(
    () =>
      [
        {
          id: 'saved' as const,
          label: t('menu.saved.label'),
          desc: t('menu.saved.desc'),
          squircleBg: mode === 'dark' ? 'rgba(99,102,241,0.18)' : '#e0e7ff',
          glyph: <Bookmark size={18} color={mode === 'dark' ? '#c7d2fe' : '#4338ca'} strokeWidth={2} />,
        },
        {
          id: 'privacy' as const,
          label: t('menu.privacy.label'),
          desc: t('menu.privacy.desc'),
          squircleBg: mode === 'dark' ? 'rgba(16,185,129,0.16)' : '#d1fae5',
          glyph: <Shield size={18} color={mode === 'dark' ? '#6ee7b7' : '#047857'} strokeWidth={2} />,
        },
        {
          id: 'notifications' as const,
          label: t('menu.notify.label'),
          desc: t('menu.notify.desc'),
          squircleBg: mode === 'dark' ? 'rgba(244,63,94,0.16)' : '#ffe4e6',
          glyph: <Bell size={18} color={mode === 'dark' ? '#fda4af' : '#be123c'} strokeWidth={2} />,
        },
        {
          id: 'account' as const,
          label: t('menu.account.label'),
          desc: t('menu.account.desc'),
          squircleBg: mode === 'dark' ? 'rgba(124,58,237,0.2)' : '#ede9fe',
          glyph: <KeyRound size={18} color={mode === 'dark' ? '#ddd6fe' : '#5b21b6'} strokeWidth={2} />,
        },
      ] as const,
    [t, mode]
  );

  const cardShell = useMemo(
    () => [
      styles.cardShell,
      {
        backgroundColor: theme.surface,
        borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'transparent',
        borderWidth: theme.mode === 'dark' ? StyleSheet.hairlineWidth : 0,
      },
      cardShadowStyle(theme),
    ],
    [theme]
  );

  if (!snapshot) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={styles.wrap}>
        <View style={styles.topThemeBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('profile.theme')}: ${mode === 'dark' ? t('profile.themeDark') : t('profile.themeLight')}. ${t('profile.themeSub')}`}
            onPress={toggleTheme}
            style={({ pressed }) => [
              styles.themeIconBtn,
              {
                backgroundColor: theme.surface,
                borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'rgba(15, 23, 42, 0.1)',
              },
              cardShadowStyle(theme),
              pressed && { opacity: 0.88 },
            ]}
          >
            {mode === 'dark' ? (
              <Moon size={18} color="#cbd5e1" strokeWidth={2} />
            ) : (
              <Sun size={18} color="#d97706" strokeWidth={2} />
            )}
          </Pressable>
        </View>
        {loading ? <Text style={[styles.note, { color: theme.profileNote }]}>{t('profile.loading')}</Text> : null}
        {error ? (
          <Text
            style={[
              styles.error,
              {
                color: theme.profileErrorText,
                backgroundColor: theme.profileErrorBg,
                borderColor: theme.profileErrorBorder,
              },
            ]}
          >
            {error}
          </Text>
        ) : null}
      </ScrollView>
    );
  }

  if (page === 'privacyPolicy') {
    return <PrivacyPolicyScreen onBack={() => setPage('home')} theme={theme} />;
  }

  if (page === 'edit') {
    return (
      <EditProfileScreen
        displayName={snapshot.user.displayName}
        bio={snapshot.user.bio}
        avatarUrl={snapshot.user.avatarUrl}
        profileBannerUrl={snapshot.user.profileBannerUrl ?? ''}
        profileAccent={snapshot.user.profileAccent ?? ''}
        profileLocation={snapshot.user.profileLocation ?? ''}
        profileLanguages={snapshot.user.profileLanguages ?? ''}
        profileInterests={snapshot.user.profileInterests ?? ''}
        profilePurpose={snapshot.user.profilePurpose ?? ''}
        profileOccupation={snapshot.user.profileOccupation ?? ''}
        profileRelationship={snapshot.user.profileRelationship ?? ''}
        profileWebsite={snapshot.user.profileWebsite ?? ''}
        onBack={() => setPage('home')}
        onSave={async (body) => {
          if (!userId) return;
          const out = await updateAccountProfile(userId, {
            ...body,
            avatarUrl: body.avatarUrl ?? snapshot.user.avatarUrl,
            gender: snapshot.user.gender,
          });
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  user: {
                    ...prev.user,
                    displayName: out.displayName,
                    bio: out.bio,
                    avatarUrl: out.avatarUrl,
                    gender: out.gender,
                    profileBannerUrl: out.profileBannerUrl ?? null,
                    profileAccent: out.profileAccent ?? null,
                    profileLocation: out.profileLocation ?? '',
                    profileLanguages: out.profileLanguages ?? '',
                    profileInterests: out.profileInterests ?? '',
                    profilePurpose: out.profilePurpose ?? '',
                    profileOccupation: out.profileOccupation ?? '',
                    profileRelationship: out.profileRelationship ?? '',
                    profileWebsite: out.profileWebsite ?? '',
                    profilePrivacy: out.profilePrivacy ?? prev.user.profilePrivacy ?? {},
                  },
                }
              : prev
          );
          await patchLocalSession({ displayName: out.displayName, bio: out.bio });
        }}
      />
    );
  }

  if (page === 'saved') {
    return (
      <SavedDropsScreen
        onBack={() => {
          pushYouPath(YOU_ROOT_PATH);
          setPage('home');
        }}
        loading={savedLoading}
        error={savedError}
        items={savedDrops}
        userId={userId}
        viewerDisplayName={snapshot.user.displayName || 'Circle user'}
        viewerAvatarUrl={snapshot.user.avatarUrl || null}
        onToggleSave={async (postId) => {
          if (!userId) return;
          const saved = await toggleDropSaveApi(userId, postId);
          if (!saved) {
            setSavedDrops((prev) => prev.filter((p) => p.id !== postId));
          } else {
            setSavedDrops((prev) =>
              prev.map((p) => (p.id === postId ? { ...p, savedByMe: true } : p))
            );
          }
        }}
      />
    );
  }

  if (page === 'privacy') {
    return (
      <PrivacySettingsScreen
        onBack={() => setPage('home')}
        value={snapshot.privacy}
        savingKey={savingPrivacyKey}
        onChangeAudience={(key, value) => {
          if (!userId) return;
          const next = { ...snapshot.privacy, [key]: value };
          setSnapshot((prev) => (prev ? { ...prev, privacy: next } : prev));
          setSavingPrivacyKey(key);
          void updatePrivacySettings(userId, next)
            .then((out) => setSnapshot((prev) => (prev ? { ...prev, privacy: out } : prev)))
            .catch((e) => Alert.alert('Privacy', e instanceof Error ? e.message : String(e)))
            .finally(() => setSavingPrivacyKey(null));
        }}
        onChangeReadReceipts={(enabled) => {
          if (!userId) return;
          const next = { ...snapshot.privacy, readReceipts: enabled };
          setSnapshot((prev) => (prev ? { ...prev, privacy: next } : prev));
          setSavingPrivacyKey('readReceipts');
          void updatePrivacySettings(userId, next)
            .then((out) => setSnapshot((prev) => (prev ? { ...prev, privacy: out } : prev)))
            .catch((e) => Alert.alert('Privacy', e instanceof Error ? e.message : String(e)))
            .finally(() => setSavingPrivacyKey(null));
        }}
      />
    );
  }

  if (page === 'notifications') {
    return (
      <NotificationsScreen
        onBack={() => setPage('home')}
        value={snapshot.notifications}
        savingKey={savingNotifyKey}
        onToggle={(key, enabled) => {
          if (!userId) return;
          const next = { ...snapshot.notifications, [key]: enabled };
          setSnapshot((prev) => (prev ? { ...prev, notifications: next } : prev));
          setSavingNotifyKey(key);
          void updateNotificationSettings(userId, next)
            .then((out) => setSnapshot((prev) => (prev ? { ...prev, notifications: out } : prev)))
            .catch((e) => Alert.alert('Notifications', e instanceof Error ? e.message : String(e)))
            .finally(() => setSavingNotifyKey(null));
        }}
      />
    );
  }

  if (page === 'account') {
    return (
      <AccountCenterScreen
        onBack={() => setPage('home')}
        email={snapshot.user.email}
        sessions={sessions}
        loadingSessions={loadingSessions}
        onChangeEmail={async (next) => {
          if (!userId) return;
          await updateAccountEmail(userId, next);
          setSnapshot((prev) => (prev ? { ...prev, user: { ...prev.user, email: next, isVerified: false } } : prev));
          await patchLocalSession({ email: next });
        }}
        onChangePassword={async (currentPassword, nextPassword) => {
          if (!userId) return;
          await updateAccountPassword(userId, currentPassword, nextPassword);
        }}
        onLogoutAllDevices={async () => {
          if (!userId) return;
          await logoutAllDevices(userId);
          await loadSessions();
        }}
      />
    );
  }

  if (page === 'adminContact') {
    return (
      <AdminContactScreen
        onBack={() => setPage('home')}
        onStartLiveChat={() => {
          onOpenAdminLiveChat();
          setPage('home');
        }}
      />
    );
  }

  if (page === 'adminModeration') {
    return (
      <AdminModerationReportsScreen
        darkMode={mode === 'dark'}
        onBack={() => setPage('home')}
      />
    );
  }

  if (page === 'storage' && userId) {
    return (
      <StorageManagementScreen
        userId={userId}
        onBack={() => setPage('home')}
        onRemoteMediaDeleted={() => void reloadSentMedia()}
      />
    );
  }

  return (
    <>
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
    >
      <View style={styles.profileHeaderEdgeToEdge}>
        <ProfileHeader
          displayName={snapshot.user.displayName}
          circleId={snapshot.user.circleId}
          email={snapshot.user.email}
          bio={snapshot.user.bio}
          avatarUrl={snapshot.user.avatarUrl}
          profileBannerUrl={snapshot.user.profileBannerUrl}
          profileAccent={snapshot.user.profileAccent}
          gender={snapshot.user.gender}
          onEditProfile={() => setPage('edit')}
          onChangeCover={() => void onChangeCover()}
          onChangeAvatar={() => void onChangeAvatar()}
          showThemeOnCover
          themeToggleAccessibilityLabel={`${t('profile.theme')}: ${mode === 'dark' ? t('profile.themeDark') : t('profile.themeLight')}. ${t('profile.themeSub')}`}
        />
      </View>

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('profile.yourCircle')}</Text>
      <View style={cardShell}>
        <Pressable
          style={({ pressed }) => [
            styles.menuRow,
            { borderBottomColor: theme.borderSubtle },
            pressed && { opacity: 0.92 },
          ]}
          onPress={() => {
            setFollowsMode('following');
            setFollowsOpen(true);
          }}
        >
          <Squircle backgroundColor={mode === 'dark' ? 'rgba(14,116,144,0.22)' : '#e0f2fe'}>
            <Users size={18} color={mode === 'dark' ? '#67e8f9' : '#0e7490'} strokeWidth={2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Circling & Circled By</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>
              {`Circling ${Math.max(0, Number(selfPublicProfile?.stats?.followingCount ?? 0))} · Circled By ${Math.max(
                0,
                Number(selfPublicProfile?.stats?.followersCount ?? 0)
              )}`}
            </Text>
          </View>
          <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} />
        </Pressable>
        {menuRows.map((item, index) => (
          <Pressable
            key={item.id}
            style={({ pressed }) => [
              styles.menuRow,
              { borderBottomColor: theme.borderSubtle },
              index === menuRows.length - 1 && styles.menuRowLast,
              pressed && { opacity: 0.92 },
            ]}
            onPress={() => {
              if (item.id === 'saved') {
                pushYouPath(SAVED_DROPS_PATH);
                void loadSaved();
              }
              if (item.id === 'account') void loadSessions();
              setPage(item.id);
            }}
          >
            <Squircle backgroundColor={item.squircleBg}>{item.glyph}</Squircle>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{item.label}</Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>{item.desc}</Text>
            </View>
            <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} />
          </Pressable>
        ))}
      </View>

      <AppPreferenceSections
        theme={theme}
        variant="profile"
        translationLanguageLabel="English"
        onOpenTranslationLanguagePicker={undefined}
        onOpenAppLanguage={() => setAppLangModalOpen(true)}
        onPrivacyNavigate={() => setPage('privacy')}
        onNotificationsNavigate={() => setPage('notifications')}
        onDevicesNavigate={() => {
          void loadSessions();
          setPage('account');
        }}
        onAdminContactNavigate={() => setPage('adminContact')}
        onDataStorageNavigate={() => setPage('storage')}
        onPrivacyPolicyPress={() => setPage('privacyPolicy')}
        privacyPolicySubtitleOverride={CIRCLE_PUBLIC_PRIVACY_POLICY_URL}
      />

      {isModerator ? (
        <>
          <Text style={[styles.sectionLabel, { color: theme.accent }]}>Circle team</Text>
          <View style={cardShell}>
            <Pressable
              style={({ pressed }) => [
                styles.menuRow,
                { borderBottomColor: theme.borderSubtle },
                styles.menuRowLast,
                pressed && { opacity: 0.92 },
              ]}
              onPress={() => setPage('adminModeration')}
            >
              <Squircle backgroundColor={mode === 'dark' ? 'rgba(220,38,38,0.18)' : '#fee2e2'}>
                <Flag size={18} color="#b91c1c" strokeWidth={2} />
              </Squircle>
              <View style={styles.rowBody}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>Moderation reports</Text>
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                  Review and resolve moderation queue
                </Text>
              </View>
              <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} />
            </Pressable>
          </View>
        </>
      ) : null}

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('profile.storageTitle')}</Text>
      <View style={cardShell}>
        <Pressable
          style={({ pressed }) => [
            styles.menuRow,
            { borderBottomColor: theme.borderSubtle },
            pressed && { opacity: 0.92 },
          ]}
          onPress={() => setPage('storage')}
        >
          <Squircle backgroundColor={mode === 'dark' ? 'rgba(2,132,199,0.2)' : '#e0f2fe'}>
            <HardDrive size={18} color={mode === 'dark' ? '#7dd3fc' : '#0369a1'} strokeWidth={2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>{t('profile.openStorageTools')}</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>{t('profile.openStorageToolsSub')}</Text>
          </View>
          <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} />
        </Pressable>

        <View style={[styles.mediaListWrap, styles.menuRowLast, { borderTopColor: theme.borderSubtle }]}>
          <View style={styles.mediaListHeader}>
            <Text style={[styles.mediaListTitle, { color: theme.text }]}>{t('profile.mediaSent')}</Text>
            <View style={styles.mediaListHeaderActions}>
              <Pressable
                style={({ pressed }) => [styles.reloadMediaBtn, pressed && { opacity: 0.75 }]}
                onPress={() => setPage('storage')}
              >
                <Text style={[styles.reloadMediaBtnText, { color: theme.accent }]}>{t('profile.allUploadTypes')}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.reloadMediaBtn, pressed && { opacity: 0.75 }]}
                onPress={() => void reloadSentMedia()}
                disabled={loadingMedia}
              >
                <Text style={[styles.reloadMediaBtnText, { color: theme.accent }]}>{t('profile.refresh')}</Text>
              </Pressable>
            </View>
          </View>
          {loadingMedia || !sentMediaFetched ? (
            <View style={styles.mediaSentBody}>
              <ActivityIndicator size="small" color={theme.accent} />
              <Text style={[styles.mediaSentStatus, { color: theme.textMuted }]}>Loading…</Text>
            </View>
          ) : sentMediaError ? (
            <Text style={[styles.mediaSentStatus, { color: theme.errorText }]}>{sentMediaError}</Text>
          ) : mediaItems.length === 0 ? (
            <Text style={[styles.mediaSentStatus, { color: theme.textMuted }]}>
              Nothing here yet — no sent images in storage.
            </Text>
          ) : (
            <FlatList
              data={mediaItems}
              horizontal
              keyExtractor={(item) => item.messageId}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mediaFlatContent}
              renderItem={({ item }) => (
                <View style={styles.mediaTile}>
                  <Image source={{ uri: item.thumbnailUrl || item.mediaUrl }} style={styles.mediaThumb} resizeMode="cover" />
                  <Pressable
                    style={({ pressed }) => [
                      styles.mediaDeleteBtn,
                      { backgroundColor: mode === 'dark' ? 'rgba(239,68,68,0.25)' : 'rgba(239,68,68,0.14)' },
                      pressed && { opacity: 0.8 },
                    ]}
                    onPress={() => deleteMediaItem(item)}
                    disabled={deletingMediaId === item.messageId}
                  >
                    <Trash2 size={14} color="#dc2626" />
                  </Pressable>
                </View>
              )}
            />
          )}
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.signOutBtn,
          {
            backgroundColor: theme.mode === 'dark' ? 'rgba(127,29,29,0.35)' : '#fef2f2',
            borderColor: theme.mode === 'dark' ? 'rgba(248,113,113,0.4)' : '#fecaca',
          },
          pressed && { opacity: 0.9 },
        ]}
        onPress={() => void onSignOut()}
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
    <Modal visible={followsOpen} transparent animationType="fade" onRequestClose={() => setFollowsOpen(false)}>
      <View style={styles.followsModalRoot}>
        <Pressable style={styles.followsBackdrop} onPress={() => setFollowsOpen(false)} accessibilityLabel="Close list" />
        <View style={[styles.followsCard, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <View style={styles.followsTabs}>
            <Pressable
              onPress={() => setFollowsMode('following')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'following' && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'following' ? theme.accent : theme.textMuted }]}>
                Circling
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setFollowsMode('followers')}
              style={({ pressed }) => [
                styles.followsTabBtn,
                followsMode === 'followers' && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
                pressed && { opacity: 0.86 },
              ]}
            >
              <Text style={[styles.followsTabText, { color: followsMode === 'followers' ? theme.accent : theme.textMuted }]}>
                Circled By
              </Text>
            </Pressable>
          </View>
          {followsLoading ? (
            <View style={styles.followsBusy}>
              <ActivityIndicator size="small" color={theme.accent} />
            </View>
          ) : followsErr ? (
            <Text style={[styles.followsStatus, { color: theme.errorText }]}>{followsErr}</Text>
          ) : followRows.length === 0 ? (
            <Text style={[styles.followsStatus, { color: theme.textMuted }]}>No people yet.</Text>
          ) : (
            <ScrollView style={styles.followsList} contentContainerStyle={styles.followsListInner}>
              {followRows.map((u) => (
                <View key={`${u.peerUserId}-${u.sinceAt}`} style={[styles.followsRow, { borderColor: theme.borderSubtle }]}>
                  <View style={styles.followsMeta}>
                    <Text style={[styles.followsName, { color: theme.text }]} numberOfLines={1}>
                      {u.displayName}
                    </Text>
                    <Text style={[styles.followsCircleId, { color: theme.textMuted }]} numberOfLines={1}>
                      {u.circleId || 'No Circle ID'}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
    <AppUiLanguagePickerModal
      visible={appLangModalOpen}
      onClose={() => setAppLangModalOpen(false)}
      onSelect={(lang) => void onPickAppUiLang(lang)}
    />
    </>
  );
}

const styles = StyleSheet.create({
  /** Align with top safe area: no extra top padding; tab label covers “You”. */
  wrap: { paddingTop: 0, paddingHorizontal: 14, paddingBottom: 120, gap: 6 },
  /** Cancel page horizontal padding so profile hero spans full viewport width. */
  profileHeaderEdgeToEdge: { marginHorizontal: -14 },
  topThemeBar: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingTop: 0,
    marginBottom: 4,
  },
  themeIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
    marginLeft: 2,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  cardShell: {
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
  },
  note: { fontWeight: '600' },
  error: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
    fontWeight: '600',
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
  rowSub: { fontSize: 12, fontWeight: '500', marginTop: 2, lineHeight: 17 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuRowLast: { borderBottomWidth: 0 },
  mediaListWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  mediaSentBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
  },
  mediaSentStatus: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 20,
    flex: 1,
  },
  mediaListHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  mediaListHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mediaListTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  reloadMediaBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  reloadMediaBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  mediaFlatContent: {
    gap: 10,
  },
  mediaTile: {
    width: 84,
    height: 84,
    borderRadius: 7,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#e2e8f0',
  },
  mediaThumb: {
    width: '100%',
    height: '100%',
  },
  mediaDeleteBtn: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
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
    borderRadius: 10,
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
  followsStatus: {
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
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  followsMeta: {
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
  signOutBtn: {
    marginTop: 8,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: { color: '#b91c1c', fontWeight: '800', fontSize: 16 },
});
