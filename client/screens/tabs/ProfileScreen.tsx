import { Bell, Bookmark, ChevronRight, HardDrive, KeyRound, Palette, Shield, Trash2 } from 'lucide-react-native';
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
import { AppPreferenceSections } from '../../components/AppPreferenceSections';
import ProfileHeader from '../../components/ProfileHeader';
import { SegmentTabs } from '../../components/SegmentTabs';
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
import { APP_UI_STAMP } from '../../lib/appUiStamp';
import { compressAndUploadPickedImage } from '../../lib/imageSend';
import { clearAppCacheData, fetchSentMedia, permanentlyDeleteSentMedia, type SentMediaItem } from '../../lib/storageManagerApi';
import EditProfileScreen from '../settings/EditProfileScreen';
import SavedDropsScreen from '../settings/SavedDropsScreen';
import PrivacySettingsScreen from '../settings/PrivacySettingsScreen';
import NotificationsScreen from '../settings/NotificationsScreen';
import AccountCenterScreen from '../settings/AccountCenterScreen';
import AdminContactScreen from '../settings/AdminContactScreen';

type Props = { onSignOut: () => void; onOpenAdminLiveChat: () => void };

type Page = 'home' | 'edit' | 'saved' | 'privacy' | 'notifications' | 'account' | 'adminContact';

const SQUIRCLE = 40;
const S_RADIUS = 12;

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
  const { session } = useAuthStore();
  const [page, setPage] = useState<Page>('home');
  const [snapshot, setSnapshot] = useState<AccountCenterSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedDrops, setSavedDrops] = useState<Array<{
    id: string;
    title: string;
    subtitle: string | null;
    kind: 'post' | 'video';
    circleSlug: string;
    savedAt: number;
  }>>([]);
  const [savingPrivacyKey, setSavingPrivacyKey] = useState<string | null>(null);
  const [savingNotifyKey, setSavingNotifyKey] = useState<keyof AccountCenterSnapshot['notifications'] | null>(
    null
  );
  const [sessions, setSessions] = useState<Array<{ id: string; createdAt: number; expiresAt: number }>>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [mediaItems, setMediaItems] = useState<SentMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [storageSectionY, setStorageSectionY] = useState<number>(0);
  const scrollRef = useRef<ScrollView | null>(null);

  const userId = session?.userId || null;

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
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [userId]);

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
      setSavedError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavedLoading(false);
    }
  }, [userId]);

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

  const reloadSentMedia = useCallback(async () => {
    if (!userId) return;
    setLoadingMedia(true);
    try {
      const list = await fetchSentMedia(userId, 'image');
      setMediaItems(list);
    } catch (e) {
      Alert.alert('Storage', e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMedia(false);
    }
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
            const uploaded = await compressAndUploadPickedImage(a.uri, a.width || 512, a.height || 512);
            const out = await updateAccountProfile(userId, {
              displayName: snapshot.user.displayName,
              bio: snapshot.user.bio || '',
              avatarUrl: uploaded.publicUrl,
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
            const uploaded = await compressAndUploadPickedImage(a.uri, a.width || 512, a.height || 512);
            const out = await updateAccountProfile(userId, {
              displayName: snapshot.user.displayName,
              bio: snapshot.user.bio || '',
              avatarUrl: uploaded.publicUrl,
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
          label: 'Saved Drops',
          desc: 'View all saved posts and videos',
          color: '#6366f1',
          glyph: <Bookmark size={20} color="#eef2ff" strokeWidth={2.2} />,
        },
        {
          id: 'privacy' as const,
          label: 'Privacy Settings',
          desc: 'Audience, visibility, and read receipts',
          color: '#059669',
          glyph: <Shield size={20} color="#ecfdf5" strokeWidth={2.2} />,
        },
        {
          id: 'notifications' as const,
          label: 'Notifications',
          desc: 'Push, mentions, and email controls',
          color: '#e11d48',
          glyph: <Bell size={20} color="#fff1f2" strokeWidth={2.2} />,
        },
        {
          id: 'account' as const,
          label: 'Account Center',
          desc: 'Email, password, sessions, and account delete',
          color: '#7c3aed',
          glyph: <KeyRound size={20} color="#f5f3ff" strokeWidth={2.2} />,
        },
      ] as const,
    []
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
        <Text style={[styles.title, { color: theme.profileTitle }]}>You</Text>
        <Text style={[styles.sub, { color: theme.profileSub }]}>Profile, account, and Circle preferences.</Text>
        {loading ? <Text style={[styles.note, { color: theme.profileNote }]}>Loading account center...</Text> : null}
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

  if (page === 'edit') {
    return (
      <EditProfileScreen
        displayName={snapshot.user.displayName}
        bio={snapshot.user.bio}
        onBack={() => setPage('home')}
        onSave={async ({ displayName, bio }) => {
          if (!userId) return;
          const out = await updateAccountProfile(userId, {
            displayName,
            bio,
            avatarUrl: snapshot.user.avatarUrl,
          });
          setSnapshot((prev) =>
            prev ? { ...prev, user: { ...prev.user, displayName: out.displayName, bio: out.bio } } : prev
          );
          await patchLocalSession({ displayName: out.displayName, bio: out.bio });
        }}
      />
    );
  }

  if (page === 'saved') {
    return (
      <SavedDropsScreen
        onBack={() => setPage('home')}
        loading={savedLoading}
        error={savedError}
        items={savedDrops}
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

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
      ref={(node) => {
        scrollRef.current = node;
      }}
    >
      <Text style={[styles.title, { color: theme.profileTitle }]}>You</Text>
      <Text style={[styles.sub, { color: theme.profileSub }]}>Profile, account, and Circle preferences.</Text>
      <Text style={[styles.uiStamp, { color: theme.textMuted }]}>UI {APP_UI_STAMP} · You tab</Text>

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>Appearance</Text>
      <View style={cardShell}>
        <View style={[styles.appearanceInner, { borderBottomColor: theme.borderSubtle }]}>
          <Squircle backgroundColor="#f59e0b">
            <Palette size={20} color="#fffbeb" strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Theme</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>Light or dark interface</Text>
          </View>
        </View>
        <View style={styles.segmentWrap}>
          <SegmentTabs
            value={mode}
            onChange={(m) => setMode(m)}
            options={[
              { key: 'light', label: 'Light' },
              { key: 'dark', label: 'Dark' },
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

      <Text style={[styles.sectionLabel, { color: theme.accent }]}>Your Circle</Text>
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
              if (item.id === 'saved') void loadSaved();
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
      />

      <Text
        style={[styles.sectionLabel, { color: theme.accent }]}
        onLayout={(e) => setStorageSectionY(e.nativeEvent.layout.y)}
      >
        Storage manager
      </Text>
      <View style={cardShell}>
        <Pressable
          style={({ pressed }) => [
            styles.menuRow,
            { borderBottomColor: theme.borderSubtle },
            mediaItems.length === 0 && styles.menuRowLast,
            pressed && { opacity: 0.92 },
          ]}
          onPress={clearLocalCache}
        >
          <Squircle backgroundColor="#0284c7">
            <HardDrive size={20} color="#f0f9ff" strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: theme.text }]}>Clear app cache</Text>
            <Text style={[styles.rowSub, { color: theme.textMuted }]}>
              {clearingCache ? 'Clearing cache...' : 'Clear local cached files and temporary app data'}
            </Text>
          </View>
          {clearingCache ? <ActivityIndicator size="small" color={theme.accent} /> : <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} />}
        </Pressable>

        {mediaItems.length > 0 ? (
          <View style={[styles.mediaListWrap, { borderTopColor: theme.borderSubtle }]}>
            <View style={styles.mediaListHeader}>
              <Text style={[styles.mediaListTitle, { color: theme.text }]}>Media you sent</Text>
              <Pressable
                style={({ pressed }) => [styles.reloadMediaBtn, pressed && { opacity: 0.75 }]}
                onPress={() => void reloadSentMedia()}
              >
                <Text style={[styles.reloadMediaBtnText, { color: theme.accent }]}>Refresh</Text>
              </Pressable>
            </View>
            {loadingMedia ? <ActivityIndicator size="small" color={theme.accent} /> : null}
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
          </View>
        ) : null}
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
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, paddingBottom: 120, gap: 8 },
  title: { fontSize: 30, fontWeight: '900' },
  sub: { fontSize: 14, fontWeight: '500', marginBottom: 4 },
  uiStamp: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.3,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  cardShell: {
    borderRadius: 22,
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
    borderRadius: 10,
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
    borderRadius: 10,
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
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    marginTop: 8,
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 15,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: { color: '#b91c1c', fontWeight: '800', fontSize: 16 },
});
