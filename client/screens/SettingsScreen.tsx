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
  UserRound,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Image,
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
import { VoiceTranscriptionSettings } from '../components/VoiceTranscriptionSettings';
import {
  fetchVoiceTranscriptionPrefs,
  saveVoiceTranscriptionPrefs,
} from '../lib/voiceTranscriptionApi';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { setShellBottomNavHidden } from '../hooks/useNavigationStore';
import { updateProfile } from '../lib/authApi';
import { readPushDebugSnapshot, syncExpoPushTokenWithServer, type PushDebugSnapshot } from '../lib/circlePush';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';
import { compressAndUploadPickedImage, pickImageAsset } from '../lib/imageSend';
import { fetchMyPushDebug, type PushDebugMine } from '../lib/pushApi';
import { settingsPageBackground } from '../components/profile/youPageColors';
import { getShellTheme, type ShellTheme } from '../lib/shellTheme';
import { avatarStyleForGender } from '../lib/userGender';
import { circleApiBaseUrl, circleApiUrlLooksLocalDev } from '../lib/circleApiEnv';
import SignOutConfirmModal from '../components/SignOutConfirmModal';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../lib/circlePublicLinks';
import PrivacyPolicyScreen from './PrivacyPolicyScreen';
import StorageManagementScreen from './settings/StorageManagementScreen';
import CrewScreen from './settings/CrewScreen';
import ChatAppearanceSettingsScreen from './settings/ChatAppearanceSettingsScreen';
import FaqScreen from './settings/FaqScreen';
import WhatsNewScreen from './settings/WhatsNewScreen';
import CircleGuideScreen from './settings/CircleGuideScreen';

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
  const [storedUserId, setStoredUserId] = useState<string | null>(null);
  const [storedCircleId, setStoredCircleId] = useState<string | null>(null);
  const [storedEmail, setStoredEmail] = useState<string | null>(null);
  const [storedVerified, setStoredVerified] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null);
  const [storedGender, setStoredGender] = useState<'male' | 'female' | 'other'>('other');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [storageManagerOpen, setStorageManagerOpen] = useState(false);
  const [privacyPolicyOpen, setPrivacyPolicyOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [chatAppearanceOpen, setChatAppearanceOpen] = useState(false);
  const [circleGuideOpen, setCircleGuideOpen] = useState(false);
  const [crewOpen, setCrewOpen] = useState(false);
  const [voiceAutoTranscribe, setVoiceAutoTranscribe] = useState(true);
  const [voiceAiEnhance, setVoiceAiEnhance] = useState(true);
  const [voiceShowAiBadge, setVoiceShowAiBadge] = useState(true);
  useEffect(() => {
    setShellBottomNavHidden(crewOpen);
    return () => setShellBottomNavHidden(false);
  }, [crewOpen]);
  const [pushDebug, setPushDebug] = useState<PushDebugSnapshot | null>(null);
  const [pushServerDebug, setPushServerDebug] = useState<PushDebugMine | null>(null);
  const [pushDebugLoading, setPushDebugLoading] = useState(false);
  const [pushDebugError, setPushDebugError] = useState<string | null>(null);
  useEffect(() => {
    void loadStoredAuth().then((a) => {
      setStoredName(a.displayName);
      setStoredUserId(a.userId);
      setStoredCircleId(a.circleId);
      setStoredEmail(a.email);
      setStoredVerified(a.isVerified);
      setHasToken(!!a.accessToken);
      setProfileAvatarUrl(a.avatarUrl);
      setStoredGender(a.gender);
    });
  }, []);

  useEffect(() => {
    const uid = session?.userId ?? storedUserId;
    if (!uid) return;
    void fetchVoiceTranscriptionPrefs(uid)
      .then((p) => {
        setVoiceAutoTranscribe(p.autoTranscribeEnabled);
        setVoiceAiEnhance(p.aiEnhanceEnabled);
        setVoiceShowAiBadge(p.showAiBadge);
      })
      .catch((e) => console.warn('[voice transcription prefs]', e));
  }, [session?.userId, storedUserId]);

  const persistVoiceTranscriptionPref = useCallback(
    async (patch: Partial<{
      autoTranscribeEnabled: boolean;
      aiEnhanceEnabled: boolean;
      showAiBadge: boolean;
    }>) => {
      const uid = session?.userId ?? storedUserId;
      if (!uid) return;
      try {
        await saveVoiceTranscriptionPrefs(uid, patch);
      } catch (e) {
        Alert.alert('Voice transcription', e instanceof Error ? e.message : String(e));
      }
    },
    [session?.userId, storedUserId]
  );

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

  const runSignOut = useCallback(async () => {
    if (!onSignOut) return;
    setSigningOut(true);
    try {
      await Promise.resolve(onSignOut());
      setSignOutModalOpen(false);
    } catch (e) {
      console.warn('[settings] sign out', e);
      Alert.alert(t('settings.signOut'), e instanceof Error ? e.message : String(e));
    } finally {
      setSigningOut(false);
    }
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

  const openStorageManager = useCallback(() => {
    if (!session?.userId) {
      Alert.alert(t('settings.storage'), t('settings.storageSignIn'));
      return;
    }
    setStorageManagerOpen(true);
  }, [session?.userId, t]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void refreshPushDebug();
  }, [refreshPushDebug]);

  if (privacyPolicyOpen) {
    return <PrivacyPolicyScreen theme={theme} onBack={() => setPrivacyPolicyOpen(false)} />;
  }

  if (whatsNewOpen) {
    return <WhatsNewScreen theme={theme} onBack={() => setWhatsNewOpen(false)} />;
  }

  if (chatAppearanceOpen) {
    return (
      <ChatAppearanceSettingsScreen theme={theme} onBack={() => setChatAppearanceOpen(false)} />
    );
  }

  if (faqOpen) {
    return <FaqScreen theme={theme} onBack={() => setFaqOpen(false)} />;
  }

  if (circleGuideOpen) {
    return <CircleGuideScreen theme={theme} onBack={() => setCircleGuideOpen(false)} />;
  }

  if (crewOpen) {
    return <CrewScreen theme={theme} onBack={() => setCrewOpen(false)} />;
  }

  if (storageManagerOpen && session?.userId) {
    return (
      <StorageManagementScreen userId={session.userId} onBack={() => setStorageManagerOpen(false)} />
    );
  }

  return (
    <>
    <SafeAreaView
      style={[styles.safe, { backgroundColor: settingsPageBackground(darkMode ? 'dark' : 'light') }]}
      edges={['top', 'left', 'right']}
    >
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
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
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
              <Squircle backgroundColor="#0369a1">
                <UserRound size={20} color="#f0f9ff" strokeWidth={2.2} />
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
          onSecureChatNavigate={goYouOrHint}
          onChatAppearanceNavigate={() => setChatAppearanceOpen(true)}
          onNotificationsNavigate={goYouOrHint}
          onDevicesNavigate={goYouOrHint}
          onAdminContactNavigate={goYouOrHint}
          onFaqNavigate={() => setFaqOpen(true)}
          onCircleGuideNavigate={() => setCircleGuideOpen(true)}
          onDataStorageNavigate={openStorageManager}
          onPrivacyPolicyPress={() => setPrivacyPolicyOpen(true)}
          privacyPolicySubtitleOverride={CIRCLE_PUBLIC_PRIVACY_POLICY_URL}
          circleAccountStatusSeed={circleId ?? session?.userId ?? null}
          circleTrustSessionUserId={session?.userId ?? storedUserId ?? null}
          onWhatsNewPress={() => setWhatsNewOpen(true)}
          onCrewNavigate={() => setCrewOpen(true)}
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
                thumbColor={darkMode ? '#e0f2fe' : '#f8fafc'}
                trackColor={{ false: '#cbd5e1', true: theme.accent }}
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

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>Voice messages</Text>
        <View style={cardWrap}>
          <VoiceTranscriptionSettings
            theme={theme}
            autoTranscribeEnabled={voiceAutoTranscribe}
            aiEnhanceEnabled={voiceAiEnhance}
            showAiBadge={voiceShowAiBadge}
            onToggleAutoTranscribe={(next) => {
              setVoiceAutoTranscribe(next);
              void persistVoiceTranscriptionPref({ autoTranscribeEnabled: next });
            }}
            onToggleAiEnhance={(next) => {
              setVoiceAiEnhance(next);
              void persistVoiceTranscriptionPref({ aiEnhanceEnabled: next });
            }}
            onToggleShowAiBadge={(next) => {
              setVoiceShowAiBadge(next);
              void persistVoiceTranscriptionPref({ showAiBadge: next });
            }}
          />
        </View>

        <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('profile.storageTitle')}</Text>
        <View style={cardWrap}>
          <SettingRow
            theme={theme}
            icon={
              <Squircle backgroundColor="#0ea5e9">
                <HardDrive size={20} color="#f0f9ff" strokeWidth={2.2} />
              </Squircle>
            }
            title={t('profile.openStorageTools')}
            subtitle={t('profile.openStorageToolsSub')}
            onPress={openStorageManager}
            isLast
          />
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
            onPress={() => setSignOutModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('settings.signOut')}
          >
            <LogOut size={20} color="#b91c1c" />
            <Text style={styles.signOutText}>{t('settings.signOut')}</Text>
          </Pressable>
        ) : null}

        {signedIn && onSignOut ? (
          <SignOutConfirmModal
            visible={signOutModalOpen}
            title={t('settings.signOutConfirmTitle')}
            message={t('settings.signOutConfirmBody')}
            confirmLabel={t('settings.signOut')}
            cancelLabel={t('settings.cancel')}
            busy={signingOut}
            onCancel={() => {
              if (!signingOut) setSignOutModalOpen(false);
            }}
            onConfirm={() => void runSignOut()}
          />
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
    </>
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
