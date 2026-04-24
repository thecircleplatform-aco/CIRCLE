import * as Clipboard from 'expo-clipboard';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import {
  ArrowLeft,
  Camera,
  ChevronRight,
  Copy,
  HardDrive,
  Image as ImageIcon,
  LogOut,
  Mail,
  Palette,
  Server,
  Trash2,
  UserRound,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Image,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppPreferenceSections } from '../components/AppPreferenceSections';
import { AutoTranslateSettingsScreen } from '../components/AutoTranslateSettingsScreen';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { updateProfile } from '../lib/authApi';
import { readPushDebugSnapshot, syncExpoPushTokenWithServer, type PushDebugSnapshot } from '../lib/circlePush';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';
import { compressAndUploadPickedImage, pickImageAsset } from '../lib/imageSend';
import { fetchMyPushDebug, type PushDebugMine } from '../lib/pushApi';
import { getShellTheme, type ShellTheme } from '../lib/shellTheme';
import { clearAppCacheData, fetchSentMedia, permanentlyDeleteSentMedia, type SentMediaItem } from '../lib/storageManagerApi';
import { avatarStyleForGender } from '../lib/userGender';
import { circleApiBaseUrl, circleApiUrlLooksLocalDev } from '../lib/circleApiEnv';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../lib/circlePublicLinks';
import PrivacyPolicyScreen from './PrivacyPolicyScreen';

export type SettingsScreenProps = {
  onBack: () => void;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onSignOut?: () => void | Promise<void>;
  translationLanguageLabel?: string;
  autoTranslateEnabled?: boolean;
  powerSavingEnabled?: boolean;
  onOpenTranslationLanguagePicker?: () => void;
  onToggleAutoTranslate?: (enabled: boolean) => void;
  onTogglePowerSaving?: (enabled: boolean) => void;
  /** Leave chat (home shell) and open the You tab for privacy, notifications, account center, etc. */
  onOpenYouTab?: () => void;
};

const SQUIRCLE = 40;
const S_RADIUS = 12;

function cardShadowStyle(theme: ShellTheme) {
  if (theme.mode === 'dark') {
    return {};
  }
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
    <View style={[styles.squircle, { backgroundColor }]}>
      {children}
    </View>
  );
}

function SettingRow({
  theme,
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  right,
  isLast,
}: {
  theme: ShellTheme;
  icon: React.ReactNode;
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  disabled?: boolean;
  right?: React.ReactNode;
  isLast?: boolean;
}) {
  const body = (
    <>
      {icon}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: theme.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.rowSub, { color: theme.textMuted }]} numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && !right ? <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} /> : null}
    </>
  );

  const rowStyle = [
    styles.settingRow,
    { borderBottomColor: theme.borderSubtle },
    isLast && styles.settingRowLast,
  ];

  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [rowStyle, pressed && { opacity: 0.92 }]}
        onPress={onPress}
        disabled={disabled}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={rowStyle}>{body}</View>;
}

export default function SettingsScreen({
  onBack,
  darkMode = false,
  onToggleTheme,
  onSignOut,
  translationLanguageLabel = 'English',
  autoTranslateEnabled = true,
  powerSavingEnabled = false,
  onOpenTranslationLanguagePicker,
  onToggleAutoTranslate,
  onTogglePowerSaving,
  onOpenYouTab,
}: SettingsScreenProps) {
  const theme = useMemo(() => getShellTheme(darkMode ? 'dark' : 'light'), [darkMode]);
  const { t } = useAppUiLocale();
  const { session } = useAuthStore();
  const [storedName, setStoredName] = useState<string | null>(null);
  const [storedCircleId, setStoredCircleId] = useState<string | null>(null);
  const [storedEmail, setStoredEmail] = useState<string | null>(null);
  const [storedVerified, setStoredVerified] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [storedGender, setStoredGender] = useState<'male' | 'female' | 'other'>('other');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [mediaItems, setMediaItems] = useState<SentMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [storageSectionY, setStorageSectionY] = useState<number>(0);
  const [scrollReady, setScrollReady] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [pushDebug, setPushDebug] = useState<PushDebugSnapshot | null>(null);
  const [pushServerDebug, setPushServerDebug] = useState<PushDebugMine | null>(null);
  const [pushDebugLoading, setPushDebugLoading] = useState(false);
  const [pushDebugError, setPushDebugError] = useState<string | null>(null);
  const scrollRef = React.useRef<ScrollView | null>(null);

  useEffect(() => {
    void loadStoredAuth().then((a) => {
      setStoredName(a.displayName);
      setStoredCircleId(a.circleId);
      setStoredEmail(a.email);
      setStoredVerified(a.isVerified);
      setHasToken(!!a.accessToken);
      setProfileAvatarUrl(a.avatarUrl);
      setStoredGender(a.gender);
    });
  }, []);

  const displayName = session?.displayName ?? storedName ?? 'Circle user';
  const circleId = session?.circleId ?? storedCircleId;
  const email = session?.email ?? storedEmail;
  const verified = session?.isVerified ?? storedVerified;
  const signedIn = !!(session?.accessToken ?? hasToken);
  const avatarUrl = session?.avatarUrl ?? profileAvatarUrl;
  const gender = session?.gender ?? storedGender;
  const fallbackAvatar = avatarStyleForGender(gender);

  const apiUrl = circleApiBaseUrl();

  const heroSubtitle = email || circleId || t('settings.guestSession');

  const copyCircleId = useCallback(async () => {
    if (!circleId) return;
    try {
      await Clipboard.setStringAsync(circleId);
      Alert.alert(t('settings.copiedTitle'), t('settings.copiedBody'));
    } catch {
      Alert.alert(t('settings.copyFailTitle'), t('settings.copyFailBody'));
    }
  }, [circleId, t]);

  const confirmSignOut = useCallback(() => {
    if (!onSignOut) return;
    const run = () => {
      void Promise.resolve(onSignOut()).catch(() => {});
    };
    Alert.alert(t('settings.signOutConfirmTitle'), t('settings.signOutConfirmBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      { text: t('settings.signOut'), style: 'destructive', onPress: run },
    ]);
  }, [onSignOut, t]);

  const saveAvatarToProfile = useCallback(
    async (nextAvatarUrl: string) => {
      const accessToken = session?.accessToken;
      if (!accessToken || !session) {
        throw new Error('Please sign in to update your profile picture.');
      }
      const out = await updateProfile(accessToken, {
        displayName: session.displayName,
        avatarUrl: nextAvatarUrl,
      });
      const stored = await loadStoredAuth();
      await saveAuthBundle({
        userId: session.userId,
        displayName: out.displayName || session.displayName,
        chatId: session.chatId,
        accessToken,
        refreshToken: stored.refreshToken || '',
        circleId: session.circleId,
        email: session.email,
        isVerified: session.isVerified,
        requiresCompletion: session.requiresCompletion,
        needsOnboarding: session.needsOnboarding,
        avatarUrl: out.avatarUrl,
        gender: session.gender,
        country: session.country ?? stored.country ?? null,
      });
      setAuthSession({
        ...session,
        displayName: out.displayName || session.displayName,
        avatarUrl: out.avatarUrl,
      });
      setStoredName(out.displayName || session.displayName);
      setProfileAvatarUrl(out.avatarUrl);
    },
    [session]
  );

  const onPickProfilePhoto = useCallback(async () => {
    if (savingAvatar) return;
    setSavingAvatar(true);
    try {
      const picked = await pickImageAsset('library');
      if (!picked) return;
      const uploaded = await compressAndUploadPickedImage(picked.uri, picked.width, picked.height);
      await saveAvatarToProfile(uploaded.publicUrl);
      Alert.alert(t('settings.profilePhotoTitle'), t('settings.profilePhotoUpdated'));
    } catch (e) {
      Alert.alert(t('settings.profilePhotoTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setSavingAvatar(false);
    }
  }, [saveAvatarToProfile, savingAvatar, t]);

  const reloadSentMedia = useCallback(async () => {
    const activeUserId = session?.userId;
    if (!activeUserId) return;
    setLoadingMedia(true);
    try {
      const list = await fetchSentMedia(activeUserId, 'image');
      setMediaItems(list);
    } catch (e) {
      Alert.alert(t('settings.storage'), e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMedia(false);
    }
  }, [session?.userId, t]);

  useEffect(() => {
    void reloadSentMedia();
  }, [reloadSentMedia]);

  const clearLocalCache = useCallback(() => {
    if (clearingCache) return;
    Alert.alert(t('settings.clearCacheConfirmTitle'), t('settings.clearCacheConfirmBody'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.clearCacheAction'),
        style: 'destructive',
        onPress: () => {
          setClearingCache(true);
          void clearAppCacheData()
            .then(() => {
              Alert.alert(t('settings.cacheClearedTitle'), t('settings.cacheClearedBody'));
            })
            .catch((e) => {
              Alert.alert(t('settings.storage'), e instanceof Error ? e.message : String(e));
            })
            .finally(() => setClearingCache(false));
        },
      },
    ]);
  }, [clearingCache, t]);

  const deleteMediaItem = useCallback(
    (item: SentMediaItem) => {
      if (!session?.userId || deletingMediaId) return;
      Alert.alert(
        t('settings.deleteMediaTitle'),
        t('settings.deleteMediaBody'),
        [
          { text: t('settings.cancel'), style: 'cancel' },
          {
            text: t('settings.deletePermanently'),
            style: 'destructive',
            onPress: () => {
              setDeletingMediaId(item.messageId);
              void permanentlyDeleteSentMedia(session.userId, item.messageId)
                .then(() => {
                  setMediaItems((prev) => prev.filter((m) => m.messageId !== item.messageId));
                })
                .catch((e) => {
                  Alert.alert(t('settings.storage'), e instanceof Error ? e.message : String(e));
                })
                .finally(() => setDeletingMediaId(null));
            },
          },
        ]
      );
    },
    [session?.userId, deletingMediaId, t]
  );

  const cardWrap = useMemo(
    () => [
      styles.card,
      {
        backgroundColor: theme.surface,
        borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'transparent',
        borderWidth: theme.mode === 'dark' ? StyleSheet.hairlineWidth : 0,
      },
      cardShadowStyle(theme),
    ],
    [theme]
  );

  const goYouOrHint = useCallback(() => {
    if (onOpenYouTab) {
      onOpenYouTab();
      return;
    }
    Alert.alert(t('settings.youTabTitle'), t('settings.youTabBody'));
  }, [onOpenYouTab, t]);

  const appVersion = Constants.nativeAppVersion || Constants.expoConfig?.version || '1.0.0';

  const refreshPushDebug = useCallback(async () => {
    if (Platform.OS === 'web') return;
    setPushDebugLoading(true);
    setPushDebugError(null);
    try {
      const local = await readPushDebugSnapshot();
      setPushDebug(local);
      const token = session?.accessToken?.trim();
      if (token) {
        const server = await fetchMyPushDebug(token);
        setPushServerDebug(server);
      } else {
        setPushServerDebug(null);
      }
    } catch (e) {
      setPushDebugError(e instanceof Error ? e.message : String(e));
    } finally {
      setPushDebugLoading(false);
    }
  }, [session?.accessToken]);

  const forcePushResync = useCallback(async () => {
    const token = session?.accessToken?.trim();
    if (!token) {
      Alert.alert('Push debug', 'No access token. Sign in first.');
      return;
    }
    setPushDebugLoading(true);
    setPushDebugError(null);
    try {
      await syncExpoPushTokenWithServer(token);
      await refreshPushDebug();
      Alert.alert('Push debug', 'Push token sync attempted. Check details below.');
    } catch (e) {
      setPushDebugError(e instanceof Error ? e.message : String(e));
    } finally {
      setPushDebugLoading(false);
    }
  }, [refreshPushDebug, session?.accessToken]);

  const openStorageManagerSection = useCallback(() => {
    if (!scrollReady) return;
    scrollRef.current?.scrollTo({
      y: Math.max(0, storageSectionY - 12),
      animated: true,
    });
  }, [scrollReady, storageSectionY]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void refreshPushDebug();
  }, [refreshPushDebug]);

  if (privacyPolicyOpen) {
    return <PrivacyPolicyScreen theme={theme} onBack={() => setPrivacyPolicyOpen(false)} />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style={darkMode ? 'light' : 'dark'} />
      <View style={[styles.topBar, { borderBottomColor: theme.borderSubtle }]}>
        <Pressable
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('settings.backToChat')}
        >
          <ArrowLeft color={theme.icon} size={24} strokeWidth={2.2} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]}>{t('settings.title')}</Text>
        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onLayout={() => setScrollReady(true)}
      >
        <View style={styles.hero}>
          <Pressable
            style={styles.heroAvatarWrap}
            onPress={() => void onPickProfilePhoto()}
            disabled={savingAvatar || !signedIn}
          >
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.heroAvatar} />
            ) : (
              <View style={[styles.heroAvatar, styles.heroFallback, { backgroundColor: fallbackAvatar.bg }]}>
                <Text style={[styles.heroFallbackText, { color: fallbackAvatar.fg }]}>
                  {fallbackAvatar.glyph}
                </Text>
              </View>
            )}
            {signedIn ? (
              <View style={[styles.heroCamera, { backgroundColor: theme.accent, borderColor: theme.surface }]}>
                <Camera size={15} color={theme.accentFg} strokeWidth={2.4} />
              </View>
            ) : null}
          </Pressable>
          <Text style={[styles.heroName, { color: theme.text }]}>{displayName}</Text>
          <Text style={[styles.heroMeta, { color: theme.textMuted }]} numberOfLines={2}>
            {savingAvatar ? t('settings.uploading') : heroSubtitle}
          </Text>
        </View>

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>Your Circle</Text>
        <View style={cardWrap}>
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor={theme.accent}>
                <Camera size={20} color={theme.accentFg} strokeWidth={2.2} />
              </Squircle>
            }
            title={t('settings.profilePhoto')}
            subtitle={signedIn ? (savingAvatar ? t('settings.uploading') : t('settings.profilePhotoChange')) : t('settings.profilePhotoSignIn')}
            onPress={signedIn ? () => void onPickProfilePhoto() : undefined}
            disabled={savingAvatar || !signedIn}
          />
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor="#6366f1">
                <UserRound size={20} color="#eef2ff" strokeWidth={2.2} />
              </Squircle>
            }
            title={t('settings.displayName')}
            subtitle={displayName}
          />
          {circleId ? (
            <SettingRow
              theme={theme}
              icon={
                <Squircle backgroundColor="#0ea5e9">
                  <Copy size={20} color="#f0f9ff" strokeWidth={2.2} />
                </Squircle>
              }
              title={t('settings.circleId')}
              subtitle={circleId}
              onPress={() => void copyCircleId()}
              isLast={!email}
            />
          ) : null}
          {email ? (
            <SettingRow
              theme={theme}
              icon={
                <Squircle backgroundColor="#059669">
                  <Mail size={20} color="#ecfdf5" strokeWidth={2.2} />
                </Squircle>
              }
              title={t('settings.email')}
              subtitle={email}
              isLast
              right={
                verified ? (
                  <Text style={styles.verifiedPill}>{t('settings.verified')}</Text>
                ) : (
                  <Text style={[styles.unverifiedPill, { color: theme.textSecondary }]}>{t('settings.pending')}</Text>
                )
              }
            />
          ) : (
            <SettingRow
              theme={theme}
              icon={
                <Squircle backgroundColor="#64748b">
                  <UserRound size={20} color="#f8fafc" strokeWidth={2.2} />
                </Squircle>
              }
              title={t('settings.account')}
              subtitle={t('settings.accountGuestSub')}
              isLast
            />
          )}
        </View>

        <AppPreferenceSections
          theme={theme}
          variant="chat"
          translationLanguageLabel={translationLanguageLabel}
          powerSavingEnabled={powerSavingEnabled}
          onTogglePowerSaving={onTogglePowerSaving}
          onOpenTranslationLanguagePicker={onOpenTranslationLanguagePicker}
          onPrivacyNavigate={goYouOrHint}
          onNotificationsNavigate={goYouOrHint}
          onDevicesNavigate={goYouOrHint}
          onAdminContactNavigate={goYouOrHint}
          onDataStorageNavigate={openStorageManagerSection}
          onPrivacyPolicyPress={() => setPrivacyPolicyOpen(true)}
          privacyPolicySubtitleOverride={CIRCLE_PUBLIC_PRIVACY_POLICY_URL}
        />

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('settings.appearance')}</Text>
        <View style={cardWrap}>
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor="#f59e0b">
                <Palette size={20} color="#fffbeb" strokeWidth={2.2} />
              </Squircle>
            }
            title={t('settings.theme')}
            subtitle={darkMode ? t('settings.themeDark') : t('settings.themeLight')}
            isLast
            right={
              <Switch
                value={darkMode}
                onValueChange={onToggleTheme}
                disabled={!onToggleTheme}
                thumbColor={darkMode ? '#c7d2fe' : '#f8fafc'}
                trackColor={{ false: '#cbd5e1', true: '#6366f1' }}
              />
            }
          />
        </View>

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('settings.connection')}</Text>
        <View style={cardWrap}>
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor="#7c3aed">
                <Server size={20} color="#f5f3ff" strokeWidth={2.2} />
              </Squircle>
            }
            title={t('settings.apiServer')}
            subtitle={apiUrl}
            isLast
          />
        </View>

        {Platform.OS !== 'web' ? (
          <>
            <Text style={[styles.sectionLabel, { color: theme.accent }]}>Push debug</Text>
            <View style={cardWrap}>
              <SettingRow
                theme={theme}
                icon={
                  <Squircle backgroundColor="#0ea5e9">
                    <Server size={20} color="#f0f9ff" strokeWidth={2.2} />
                  </Squircle>
                }
                title="Local token state"
                subtitle={
                  pushDebug
                    ? `Permission: ${pushDebug.permissionStatus}\nProject ID: ${pushDebug.projectId || 'missing'}\nDevice: ${pushDebug.isDevice ? 'yes' : 'no'}\nToken: ${pushDebug.expoPushToken ? 'present' : 'missing'}`
                    : pushDebugLoading
                      ? 'Loading push debug...'
                      : 'No data yet.'
                }
              />
              <SettingRow
                theme={theme}
                icon={
                  <Squircle backgroundColor="#7c3aed">
                    <HardDrive size={20} color="#f5f3ff" strokeWidth={2.2} />
                  </Squircle>
                }
                title="Server token rows"
                subtitle={
                  pushServerDebug
                    ? `Count: ${pushServerDebug.count}${
                        pushServerDebug.tokens[0]
                          ? `\nLatest: ...${pushServerDebug.tokens[0].tokenSuffix} (${pushServerDebug.tokens[0].platform || 'unknown'})`
                          : ''
                      }`
                    : session?.accessToken
                      ? 'No server debug data yet.'
                      : 'Sign in to fetch server token rows.'
                }
                isLast
                right={pushDebugLoading ? <ActivityIndicator size="small" color={theme.accent} /> : undefined}
              />
            </View>
            <View style={styles.pushDebugButtons}>
              <Pressable
                style={({ pressed }) => [styles.pushDebugBtn, { borderColor: theme.borderSubtle }, pressed && { opacity: 0.85 }]}
                onPress={() => void refreshPushDebug()}
              >
                <Text style={[styles.pushDebugBtnText, { color: theme.text }]}>Refresh debug</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.pushDebugBtn, { borderColor: theme.borderSubtle }, pressed && { opacity: 0.85 }]}
                onPress={() => void forcePushResync()}
              >
                <Text style={[styles.pushDebugBtnText, { color: theme.text }]}>Re-sync token</Text>
              </Pressable>
            </View>
            {pushDebugError ? (
              <Text style={[styles.storageNote, { color: '#ef4444' }]}>Push debug error: {pushDebugError}</Text>
            ) : null}
          </>
        ) : null}

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('settings.translation')}</Text>
        <View style={cardWrap}>
          <AutoTranslateSettingsScreen
            theme={theme}
            translationLanguageLabel={translationLanguageLabel}
            autoTranslateEnabled={autoTranslateEnabled}
            onOpenTranslationLanguagePicker={onOpenTranslationLanguagePicker}
            onToggleAutoTranslate={onToggleAutoTranslate}
          />
        </View>

        <Text
          style={[styles.sectionLabel, { color: theme.accent }]}
          onLayout={(e) => setStorageSectionY(e.nativeEvent.layout.y)}
        >
          {t('profile.storageTitle')}
        </Text>
        <View style={cardWrap}>
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor="#0ea5e9">
                <HardDrive size={20} color="#f0f9ff" strokeWidth={2.2} />
              </Squircle>
            }
            title={t('profile.clearCache')}
            subtitle={clearingCache ? t('profile.clearing') : t('profile.clearCacheSub')}
            onPress={clearLocalCache}
            disabled={clearingCache}
            isLast={mediaItems.length === 0}
            right={clearingCache ? <ActivityIndicator size="small" color={theme.accent} /> : undefined}
          />
          {mediaItems.length > 0 ? (
            <View style={[styles.mediaListWrap, { borderTopColor: theme.borderSubtle }]}>
              <View style={styles.mediaListHeader}>
                <Text style={[styles.mediaListTitle, { color: theme.text }]}>{t('profile.mediaSent')}</Text>
                <Pressable
                  style={({ pressed }) => [styles.reloadMediaBtn, pressed && { opacity: 0.75 }]}
                  onPress={() => void reloadSentMedia()}
                >
                  <Text style={[styles.reloadMediaBtnText, { color: theme.accent }]}>{t('profile.refresh')}</Text>
                </Pressable>
              </View>
              {loadingMedia ? <ActivityIndicator size="small" color={theme.accent} /> : null}
              <FlatList
                data={mediaItems}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyExtractor={(item) => item.messageId}
                contentContainerStyle={styles.mediaFlatContent}
                renderItem={({ item }) => (
                  <View style={styles.mediaTile}>
                    <Image
                      source={{ uri: item.thumbnailUrl || item.mediaUrl }}
                      style={styles.mediaThumb}
                      resizeMode="cover"
                    />
                    <Pressable
                      style={({ pressed }) => [
                        styles.mediaDeleteBtn,
                        { backgroundColor: theme.mode === 'dark' ? 'rgba(239,68,68,0.25)' : 'rgba(239,68,68,0.14)' },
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
        <Text style={[styles.storageNote, { color: theme.textMuted }]}>
          {t('settings.storageNote')}
        </Text>

        {signedIn && onSignOut ? (
          <Pressable
            style={({ pressed }) => [
              styles.signOutBtn,
              {
                backgroundColor: theme.mode === 'dark' ? 'rgba(127,29,29,0.35)' : '#fef2f2',
                borderColor: theme.mode === 'dark' ? 'rgba(248,113,113,0.4)' : '#fecaca',
              },
              pressed && { opacity: 0.88 },
            ]}
            onPress={confirmSignOut}
            accessibilityRole="button"
            accessibilityLabel={t('settings.signOut')}
          >
            <LogOut size={20} color="#b91c1c" />
            <Text style={styles.signOutText}>{t('settings.signOut')}</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.footerNote, { color: theme.textMuted }]}>
          Circle {appVersion} · {Platform.OS}
          {'\n'}
          API: {circleApiBaseUrl()}
          {circleApiUrlLooksLocalDev()
            ? `\n${t('settings.localDevHint')}`
            : ''}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    padding: 10,
    borderRadius: 8,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
  },
  topBarSpacer: { width: 44 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
  },
  hero: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 22,
  },
  heroAvatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  heroAvatar: {
    width: 92,
    height: 92,
    borderRadius: 12,
  },
  heroFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroFallbackText: {
    fontSize: 34,
    fontWeight: '800',
  },
  heroCamera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
  heroName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  heroMeta: {
    marginTop: 6,
    fontSize: 15,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 24,
    lineHeight: 21,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
    marginLeft: 4,
    letterSpacing: -0.2,
  },
  card: {
    borderRadius: 10,
    overflow: 'hidden',
    marginBottom: 18,
  },
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  settingRowLast: {
    borderBottomWidth: 0,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  rowSub: { marginTop: 3, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  verifiedPill: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803d',
    backgroundColor: 'rgba(34,197,94,0.12)',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  unverifiedPill: {
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: 'rgba(245,158,11,0.12)',
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 10,
    paddingVertical: 16,
    marginBottom: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#b91c1c',
  },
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
  storageNote: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: -10,
    marginBottom: 16,
    marginHorizontal: 6,
  },
  pushDebugButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: -8,
    marginBottom: 14,
  },
  pushDebugBtn: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushDebugBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footerNote: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
});
