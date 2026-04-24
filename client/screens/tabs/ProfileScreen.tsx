import { Bell, Bookmark, ChevronRight, Flag, HardDrive, KeyRound, Palette, Shield, Trash2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
} from 'react-native';
import type { ShellTheme } from '../../lib/shellTheme';
import * as ImagePicker from 'expo-image-picker';
import AppUiLanguagePickerModal from '../../components/AppUiLanguagePickerModal';
import { AppPreferenceSections } from '../../components/AppPreferenceSections';
import ProfileHeader from '../../components/ProfileHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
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
import { clearAppCacheData, fetchSentMedia, permanentlyDeleteSentMedia, type SentMediaItem } from '../../lib/storageManagerApi';
import { fetchTranslationPrefs, saveTranslationPrefs } from '../../lib/translationPrefsApi';
import EditProfileScreen from '../settings/EditProfileScreen';
import SavedDropsScreen from '../settings/SavedDropsScreen';
import PrivacySettingsScreen from '../settings/PrivacySettingsScreen';
import NotificationsScreen from '../settings/NotificationsScreen';
import AccountCenterScreen from '../settings/AccountCenterScreen';
import AdminContactScreen from '../settings/AdminContactScreen';
import AdminModerationReportsScreen from '../AdminModerationReportsScreen';
import PrivacyPolicyScreen from '../PrivacyPolicyScreen';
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
  | 'privacyPolicy';

const SQUIRCLE = 40;
const S_RADIUS = 8;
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
    ? { boxShadow: '0 2px 18px rgba(15, 23, 42, 0.07)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 3,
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
  const { mode, setMode, theme } = useShellTheme();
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
  const [clearingCache, setClearingCache] = useState(false);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [storageSectionY, setStorageSectionY] = useState<number>(0);
  const scrollRef = useRef<ScrollView | null>(null);
  const [isModerator, setIsModerator] = useState<boolean | null>(null);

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

  const clearLocalCache = useCallback(() => {
    if (clearingCache) return;
    Alert.alert('Clear app cache', 'This clears local cached images and temporary app data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear cache',
        style: 'destructive',
        onPress: () => {
          setClearingCache(true);
          void clearAppCacheData()
            .then(() => Alert.alert('Cache cleared', 'Local cache has been cleared.'))
            .catch((e) => Alert.alert('Storage', e instanceof Error ? e.message : String(e)))
            .finally(() => setClearingCache(false));
        },
      },
    ]);
  }, [clearingCache]);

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

  const menuRows = useMemo(
    () =>
      [
        {
          id: 'saved' as const,
          label: t('menu.saved.label'),
          desc: t('menu.saved.desc'),
          color: '#6366f1',
          glyph: <Bookmark size={20} color="#eef2ff" strokeWidth={2.2} />,
        },
        {
          id: 'privacy' as const,
          label: t('menu.privacy.label'),
          desc: t('menu.privacy.desc'),
          color: '#059669',
          glyph: <Shield size={20} color="#ecfdf5" strokeWidth={2.2} />,
        },
        {
          id: 'notifications' as const,
          label: t('menu.notify.label'),
          desc: t('menu.notify.desc'),
          color: '#e11d48',
          glyph: <Bell size={20} color="#fff1f2" strokeWidth={2.2} />,
        },
        {
          id: 'account' as const,
          label: t('menu.account.label'),
          desc: t('menu.account.desc'),
          color: '#7c3aed',
          glyph: <KeyRound size={20} color="#f5f3ff" strokeWidth={2.2} />,
        },
      ] as const,
    [t]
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
        <Text style={[styles.title, { color: theme.profileTitle }]}>{t('profile.title')}</Text>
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

  return (
    <>
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
      ref={(node) => {
        scrollRef.current = node;
      }}
    >
      <Text style={[styles.title, { color: theme.profileTitle }]}>{t('profile.title')}</Text>

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('profile.appearance')}</Text>
      <View style={cardShell}>
        <View style={[styles.appearanceInner, { borderBottomColor: theme.borderSubtle }]}>
          <Squircle backgroundColor="#f59e0b">
            <Palette size={20} color="#fffbeb" strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>{t('profile.theme')}</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>{t('profile.themeSub')}</Text>
          </View>
        </View>
        <View style={styles.segmentWrap}>
          <SegmentTabs
            value={mode}
            onChange={(m) => setMode(m)}
            options={[
              { key: 'light', label: t('profile.themeLight') },
              { key: 'dark', label: t('profile.themeDark') },
            ]}
          />
        </View>
      </View>

      <ProfileHeader
        displayName={snapshot.user.displayName}
        circleId={snapshot.user.circleId}
        email={snapshot.user.email}
        bio={snapshot.user.bio}
        avatarUrl={snapshot.user.avatarUrl}
        gender={snapshot.user.gender}
        onEditProfile={() => setPage('edit')}
        onChangeAvatar={() => void onChangeAvatar()}
      />

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('profile.yourCircle')}</Text>
      <View style={cardShell}>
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
            <Squircle backgroundColor={item.color}>{item.glyph}</Squircle>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: theme.text }]}>{item.label}</Text>
              <Text style={[styles.rowSub, { color: theme.textMuted }]}>{item.desc}</Text>
            </View>
            <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} />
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
        onDataStorageNavigate={() => {
          scrollRef.current?.scrollTo({ y: Math.max(0, storageSectionY - 12), animated: true });
        }}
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
              <Squircle backgroundColor="#b91c1c">
                <Flag size={20} color="#fef2f2" strokeWidth={2.2} />
              </Squircle>
              <View style={styles.rowBody}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>Moderation reports</Text>
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                  Review and resolve moderation queue
                </Text>
              </View>
              <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} />
            </Pressable>
          </View>
        </>
      ) : null}

      <Text
        style={[styles.sectionLabel, { color: theme.accent }]}
        onLayout={(e) => setStorageSectionY(e.nativeEvent.layout.y)}
      >
        {t('profile.storageTitle')}
      </Text>
      <View style={cardShell}>
        <Pressable
          style={({ pressed }) => [
            styles.menuRow,
            { borderBottomColor: theme.borderSubtle },
            pressed && { opacity: 0.92 },
          ]}
          onPress={clearLocalCache}
        >
          <Squircle backgroundColor="#0284c7">
            <HardDrive size={20} color="#f0f9ff" strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>{t('profile.clearCache')}</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>
              {clearingCache ? t('profile.clearing') : t('profile.clearCacheSub')}
            </Text>
          </View>
          {clearingCache ? <ActivityIndicator size="small" color={theme.accent} /> : <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} />}
        </Pressable>

        <View style={[styles.mediaListWrap, styles.menuRowLast, { borderTopColor: theme.borderSubtle }]}>
          <View style={styles.mediaListHeader}>
            <Text style={[styles.mediaListTitle, { color: theme.text }]}>{t('profile.mediaSent')}</Text>
            <Pressable
              style={({ pressed }) => [styles.reloadMediaBtn, pressed && { opacity: 0.75 }]}
              onPress={() => void reloadSentMedia()}
              disabled={loadingMedia}
            >
              <Text style={[styles.reloadMediaBtnText, { color: theme.accent }]}>{t('profile.refresh')}</Text>
            </Pressable>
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
    <AppUiLanguagePickerModal
      visible={appLangModalOpen}
      onClose={() => setAppLangModalOpen(false)}
      onSelect={(lang) => void onPickAppUiLang(lang)}
    />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 120, gap: 8 },
  title: { fontSize: 30, fontWeight: '900' },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  cardShell: {
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 14,
  },
  appearanceInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  segmentWrap: { paddingHorizontal: 12, paddingVertical: 10 },
  note: { fontWeight: '600' },
  error: {
    borderWidth: 1,
    borderRadius: 7,
    padding: 10,
    fontWeight: '600',
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  rowSub: { fontSize: 13, fontWeight: '500', marginTop: 3, lineHeight: 18 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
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
  signOutBtn: {
    marginTop: 8,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: { color: '#b91c1c', fontWeight: '800', fontSize: 16 },
});
