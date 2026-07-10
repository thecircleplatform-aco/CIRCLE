import {
  ChevronRight,
  Flag,
  KeyRound,
  LogOut,
  Moon,
  Phone,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  InteractionManager,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ShellTheme } from '../../lib/shellTheme';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import AppUiLanguagePickerModal from '../../components/AppUiLanguagePickerModal';
import ProfileYouBody from '../../components/profile/ProfileYouBody';
import ProfileYouShell from '../../components/profile/ProfileYouShell';
import { pickYouProfileMedia } from '../../components/profile/profileMediaUri';
import type { YouProfileSection } from '../../components/profile/ProfileYouFooter';
import PremiumSectionHeader from '../../components/premium/PremiumSectionHeader';
import PremiumSurface from '../../components/premium/PremiumSurface';
import { CircleAccountStatusSection, deriveCircleStatusDemo } from '../../components/CircleAccountStatusSection';
import { fetchAccountTrust } from '../../lib/accountTrustApi';
import { subscribeAccountTrustRefresh } from '../../lib/accountTrustEvents';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  fetchAccountCenter,
  fetchActiveSessions,
  fetchSavedDrops,
  deleteAccountApi,
  logoutAllDevices,
  revokeSession,
  updateAccountEmail,
  updateAccountPassword,
  updateAccountProfile,
  updateNotificationSettings,
  updatePrivacySettings,
  accountCenterSnapshotFromSession,
  type AccountCenterSnapshot,
  type UpdateAccountProfileBody,
} from '../../lib/accountCenterApi';
import type { AuthSuccess } from '../../lib/authApi';
import { fetchNotesStatsApi } from '../../lib/notesApi';
import { getAuthSnapshot, setAuthSession, useAuthStore } from '../../hooks/useAuthStore';
import {
  getTabBeforeYou,
  registerYouSubPageBackHandler,
  setActiveTab,
  setShellBottomNavHidden,
  setYouSubPageDepth,
} from '../../hooks/useNavigationStore';
import { shouldUseDesktopChatsSplit } from '../../lib/desktopChatsLayout';
import { shellScrollPaddingBottom } from '../../lib/shellLayout';
import { getRefreshTokenSessionId, loadStoredAuth, saveAuthBundle, setMemoryAccessToken } from '../../lib/circleSession';
import { compressAndUploadPickedImage, pickImageAsset } from '../../lib/imageSend';
import type { AppUiLang } from '../../lib/appUiLang';
import { appUiLangToTranslationTarget } from '../../lib/appUiLang';
import { fetchSentMedia, permanentlyDeleteSentMedia, type SentMediaItem } from '../../lib/storageManagerApi';
import { fetchTranslationPrefs, saveTranslationPrefs } from '../../lib/translationPrefsApi';
import { fetchUserPublicProfileApi, type PublicUserProfile } from '../../lib/circleSpacesApi';
import EditProfileScreen from '../settings/EditProfileScreen';
import ProfileConnectionsScreen, { type ProfileConnectionsSegment } from '../settings/ProfileConnectionsScreen';
import SavedDropsScreen from '../settings/SavedDropsScreen';
import PrivacySettingsScreen from '../settings/PrivacySettingsScreen';
import AppearanceSettingsScreen from '../settings/AppearanceSettingsScreen';
import ChatAppearanceSettingsScreen from '../settings/ChatAppearanceSettingsScreen';
import SecureChatSettingsScreen from '../settings/SecureChatSettingsScreen';
import NotificationsScreen from '../settings/NotificationsScreen';
import PhoneContactsScreen from '../settings/PhoneContactsScreen';
import AccountCenterScreen from '../settings/AccountCenterScreen';
import DevicesSessionsScreen from '../settings/DevicesSessionsScreen';
import WhatsNewScreen from '../settings/WhatsNewScreen';
import CallHistoryScreen from '../CallHistoryScreen';
import AdminContactScreen from '../settings/AdminContactScreen';
import CrewScreen from '../settings/CrewScreen';
import FaqScreen from '../settings/FaqScreen';
import CircleGuideScreen from '../settings/CircleGuideScreen';
import { useGuide } from '../../contexts/GuideContext';
import AdminModerationReportsScreen from '../AdminModerationReportsScreen';
import CreatorStudioAdminReviewScreen from '../CreatorStudioAdminReviewScreen';
import PrivacyPolicyScreen from '../PrivacyPolicyScreen';
import StorageManagementScreen from '../settings/StorageManagementScreen';
import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import SettingsHubScreen from '../settings/SettingsHubScreen';
import DeleteAccountConfirmModal from '../../components/settings/DeleteAccountConfirmModal';
import CallSettingsScreen from '../settings/CallSettingsScreen';
import CreatorStudioScreen from '../settings/CreatorStudioScreen';
import { fetchPowerSavingEnabled, savePowerSavingEnabled } from '../../lib/powerSavingPrefsApi';
import {
  canAddAnotherAccountOnDevice,
  canRegisterAnotherPersonAccount,
  prepareNewAccountOnDevice,
  showAccountLimitAlert,
} from '../../lib/circleMultiAccount';
import { fetchAdminMe } from '../../lib/adminApi';
import SignOutConfirmModal from '../../components/SignOutConfirmModal';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { CIRCLE_PUBLIC_PRIVACY_POLICY_URL } from '../../lib/circlePublicLinks';
import { SAVED_DROPS_PATH } from '../../lib/chatRoute';
import { toggleDropSaveApi, type DropPost } from '../../lib/dropsApi';
import type { CircleCallPrefsApi, IncomingCallPolicy } from '../../lib/dmP2pCallApi';
import { loadLocalCallPrefs, syncCallPrefsFromServer, updateCallPrefsOnServer } from '../../lib/circleCallsPrefs';
import { useRevenueCat } from '../../hooks/useRevenueCat';

type Props = {
  onSignOut: () => void;
  onBeginNewAccount?: () => void | Promise<void>;
  onOpenAdminLiveChat: () => void;
  onOpenAiSupportFullScreen: () => void;
  /** Open another member’s full profile (stack / web route). */
  onOpenUserProfile?: (userId: string) => void;
  /** Increment to force-open Creator Studio from elsewhere (e.g. Explore header icon). */
  openCreatorStudioTrigger?: number;
  onOpenNoteComposer?: () => void;
  onOpenFriendsNotesFeed?: () => void;
};

type Page =
  | 'home'
  | 'edit'
  | 'saved'
  | 'connections'
  | 'privacy'
  | 'secureChat'
  | 'appearance'
  | 'chatAppearance'
  | 'notifications'
  | 'devices'
  | 'account'
  | 'adminContact'
  | 'faq'
  | 'adminModeration'
  | 'creatorStudioAdminReview'
  | 'privacyPolicy'
  | 'whatsNew'
  | 'crew'
  | 'storage'
  | 'creatorStudio'
  | 'callHistory'
  | 'circleGuide'
  | 'settings'
  | 'callSettings'
  | 'circleStatus'
  | 'phoneContacts';

/** Nested settings screens opened from the settings hub. */
const SETTINGS_SUB_PAGES: ReadonlySet<Page> = new Set([
  'privacy',
  'secureChat',
  'appearance',
  'chatAppearance',
  'notifications',
  'account',
  'adminContact',
  'faq',
  'privacyPolicy',
  'whatsNew',
  'crew',
  'circleGuide',
  'callHistory',
  'circleStatus',
  'callSettings',
  'phoneContacts',
  'storage',
  'adminModeration',
  'creatorStudioAdminReview',
]);

const SQUIRCLE = 34;
const S_RADIUS = 7;
const YOU_ROOT_PATH = '/you';
const YOU_CONNECTIONS_PATH = '/you/connections';
const YOU_DEVICES_PATH = '/you/devices';
const LEGACY_SAVED_DROPS_PATH = '/you/saveddrops';
function normalizeWebPath(pathname: string): string {
  return String(pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
}

function parseYouSubPage(pathname: string): Extract<Page, 'home' | 'saved' | 'connections' | 'devices'> | null {
  const path = normalizeWebPath(pathname);
  if (path === SAVED_DROPS_PATH || path === LEGACY_SAVED_DROPS_PATH) return 'saved';
  if (path === YOU_CONNECTIONS_PATH) return 'connections';
  if (path === YOU_DEVICES_PATH) return 'devices';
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

export default function ProfileScreen({
  onSignOut,
  onBeginNewAccount,
  onOpenAdminLiveChat,
  onOpenAiSupportFullScreen,
  onOpenUserProfile,
  openCreatorStudioTrigger = 0,
  onOpenNoteComposer,
  onOpenFriendsNotesFeed,
}: Props) {
  const { mode, theme, toggleTheme } = useShellTheme();
  const { t, setLang } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const desktopMainPane = shouldUseDesktopChatsSplit(windowWidth);
  const desktopYouColumn = Platform.OS === 'web' && windowWidth >= 768 && !desktopMainPane;
  const desktopSidebar = Platform.OS === 'web' && windowWidth >= 1024;
  const scrollBottomInset = desktopSidebar
    ? insets.bottom + 24
    : shellScrollPaddingBottom('floatingNav', insets.bottom);
  const { setGuideOpenHandler } = useGuide();
  const [appLangModalOpen, setAppLangModalOpen] = useState(false);
  const { session } = useAuthStore();
  const [page, setPage] = useState<Page>('home');
  const [youSection, setYouSection] = useState<YouProfileSection>('drops');
  const [snapshot, setSnapshot] = useState<AccountCenterSnapshot | null>(() =>
    accountCenterSnapshotFromSession(session)
  );
  const [loading, setLoading] = useState(() => !accountCenterSnapshotFromSession(session));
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
  const [currentDeviceSessionId, setCurrentDeviceSessionId] = useState<string | null>(null);
  const [mediaItems, setMediaItems] = useState<SentMediaItem[]>([]);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [sentMediaFetched, setSentMediaFetched] = useState(false);
  const [sentMediaError, setSentMediaError] = useState<string | null>(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);
  const [isModerator, setIsModerator] = useState<boolean | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(false);
  const [selfPublicProfile, setSelfPublicProfile] = useState<PublicUserProfile | null>(null);
  const [notesCount, setNotesCount] = useState(0);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [connectionsInitialSegment, setConnectionsInitialSegment] = useState<ProfileConnectionsSegment>('following');
  const [callPrefs, setCallPrefs] = useState<CircleCallPrefsApi | null>(null);
  const [powerSavingEnabled, setPowerSavingEnabled] = useState(false);
  const [circleStatusHealthPercent, setCircleStatusHealthPercent] = useState<number | null>(null);
  const profileScrollRef = useRef<ScrollView>(null);
  const profileScrollOffsets = useRef({ settings: 0, status: 0 });
  const settingsSubReturnRef = useRef<Page>('home');

  const openSettingsSub = useCallback((next: Page) => {
    settingsSubReturnRef.current = 'settings';
    setPage(next);
  }, []);

  const backFromSettingsSub = useCallback(() => {
    setPage(settingsSubReturnRef.current);
  }, []);

  const handleYouNavigateBack = useCallback(() => {
    if (page !== 'home') {
      if (page === 'settings') {
        setPage('home');
        pushYouPath(YOU_ROOT_PATH);
        return;
      }
      if (
        page === 'edit' ||
        page === 'saved' ||
        page === 'connections' ||
        page === 'devices' ||
        page === 'creatorStudio'
      ) {
        setPage('home');
        pushYouPath(YOU_ROOT_PATH);
        return;
      }
      if (SETTINGS_SUB_PAGES.has(page)) {
        backFromSettingsSub();
        return;
      }
      setPage('home');
      pushYouPath(YOU_ROOT_PATH);
      return;
    }
    if (youSection !== 'drops') {
      setYouSection('drops');
      return;
    }
    setActiveTab(getTabBeforeYou());
  }, [backFromSettingsSub, page, youSection]);
  const patchLocalSessionRef = useRef<
    (next: {
      displayName?: string;
      avatarUrl?: string | null;
      profileBannerUrl?: string | null;
      bio?: string;
      email?: string | null;
    }) => Promise<void>
  >(async () => {});

  const userId = session?.userId || null;
  const appVersion = Constants.nativeAppVersion || Constants.expoConfig?.version || '1.0.0';
  const youMedia = useMemo(
    () =>
      snapshot
        ? pickYouProfileMedia(snapshot.user, selfPublicProfile, session)
        : { avatarUrl: null as string | null, profileBannerUrl: null as string | null },
    [snapshot, selfPublicProfile, session]
  );

  useEffect(() => {
    setShellBottomNavHidden(page === 'crew');
    return () => setShellBottomNavHidden(false);
  }, [page]);

  useEffect(() => {
    setYouSubPageDepth(page === 'home' ? 'root' : 'subpage');
    return () => setYouSubPageDepth('root');
  }, [page]);

  useEffect(() => {
    registerYouSubPageBackHandler(handleYouNavigateBack);
    return () => registerYouSubPageBackHandler(null);
  }, [handleYouNavigateBack]);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleYouNavigateBack();
      return true;
    });
    return () => sub.remove();
  }, [handleYouNavigateBack]);

  const scrollProfileTo = useCallback((offsetY: number) => {
    profileScrollRef.current?.scrollTo({ y: Math.max(0, offsetY - 12), animated: true });
  }, []);

  useEffect(() => {
    setGuideOpenHandler(() => {
      settingsSubReturnRef.current = 'home';
      setPage('circleGuide');
    });
    return () => setGuideOpenHandler(null);
  }, [setGuideOpenHandler]);

  useEffect(() => {
    void fetchPowerSavingEnabled().then(setPowerSavingEnabled);
  }, []);

  const circleStatusSeed = userId ?? snapshot?.user.circleId ?? snapshot?.user.displayName ?? null;

  const loadCircleStatusHealth = useCallback(async () => {
    const uid = userId?.trim();
    if (!uid) {
      setCircleStatusHealthPercent(deriveCircleStatusDemo(circleStatusSeed).health);
      return;
    }
    try {
      const trust = await fetchAccountTrust(uid);
      setCircleStatusHealthPercent(trust.healthPercent);
    } catch {
      setCircleStatusHealthPercent(deriveCircleStatusDemo(circleStatusSeed).health);
    }
  }, [userId, circleStatusSeed]);

  useEffect(() => {
    void loadCircleStatusHealth();
  }, [loadCircleStatusHealth]);

  useEffect(() => {
    return subscribeAccountTrustRefresh(() => {
      void loadCircleStatusHealth();
    });
  }, [loadCircleStatusHealth]);

  const {
    supported: revenueCatSupported,
    loading: revenueCatLoading,
    error: revenueCatError,
    hasCirclePro,
    offeringReady,
    refresh: refreshRevenueCat,
    presentPaywall,
    purchaseProduct,
    restore: restoreRevenueCat,
    openCustomerCenter,
  } = useRevenueCat(userId);

  const persistCallPrefsPatch = useCallback(
    async (patch: Partial<{
      incomingPolicy: IncomingCallPolicy;
      lowData: boolean;
      autoSpeaker: boolean;
      cameraDefaultOn: boolean;
      saveCallHistory: boolean;
    }>) => {
      if (!userId) return;
      try {
        const next = await updateCallPrefsOnServer(userId, patch);
        setCallPrefs(next);
      } catch (e) {
        Alert.alert('Calls', e instanceof Error ? e.message : String(e));
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!userId) {
      setIsModerator(null);
      return undefined;
    }
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      void (async () => {
        try {
          const me = await fetchAdminMe(userId);
          if (!cancelled) {
            setIsModerator(me != null);
            setIsSuperAdmin(Boolean(me?.isSuperAdmin));
          }
        } catch {
          if (!cancelled) {
            setIsModerator(false);
            setIsSuperAdmin(false);
          }
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || page !== 'home') return undefined;
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      void (async () => {
        try {
          const local = await loadLocalCallPrefs(userId);
          if (!cancelled) setCallPrefs(local);
          const next = await syncCallPrefsFromServer(userId);
          if (!cancelled) setCallPrefs(next);
        } catch {
          if (!cancelled) {
            try {
              setCallPrefs(await loadLocalCallPrefs(userId));
            } catch {
              setCallPrefs(null);
            }
          }
        }
      })();
    });
    return () => {
      cancelled = true;
      task.cancel();
    };
  }, [userId, page]);

  useEffect(() => {
    if (!openCreatorStudioTrigger) return;
    setPage('home');
    setYouSection('status');
  }, [openCreatorStudioTrigger]);

  const refreshAll = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const out = await fetchAccountCenter(userId);
      setSnapshot((prev) => {
        const mergedUser = {
          ...out.user,
          avatarUrl: out.user.avatarUrl?.trim() || prev?.user.avatarUrl?.trim() || null,
          profileBannerUrl: out.user.profileBannerUrl?.trim() || prev?.user.profileBannerUrl?.trim() || null,
        };
        return { ...out, user: mergedUser };
      });
      setLoading(false);

      void (async () => {
        const prof = await fetchUserPublicProfileApi(userId, userId).catch(() => null);
        if (prof) {
          setSelfPublicProfile(prof);
          setSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  user: {
                    ...prev.user,
                    avatarUrl: prev.user.avatarUrl?.trim() || prof.avatarUrl?.trim() || null,
                    profileBannerUrl:
                      prev.user.profileBannerUrl?.trim() || prof.bannerUrl?.trim() || null,
                  },
                }
              : prev
          );
        }
      })();

      void fetchNotesStatsApi(userId, userId)
        .then((noteStats) => setNotesCount(Math.max(0, Number(noteStats.total ?? 0))))
        .catch(() => setNotesCount(0));

      const authSnap = getAuthSnapshot().session;
      const mergedBanner = out.user.profileBannerUrl?.trim() || null;
      const mergedAvatar = out.user.avatarUrl?.trim() || null;
      if (authSnap && (mergedAvatar || mergedBanner)) {
        if (mergedBanner) {
          setAuthSession({ ...authSnap, profileBannerUrl: mergedBanner });
        }
        void patchLocalSessionRef.current({
          avatarUrl: mergedAvatar ?? undefined,
          profileBannerUrl: mergedBanner ?? undefined,
        });
      }
    } catch (e) {
      setError(humanizeCircleFetchError(e, t));
      setLoading(false);
    }
  }, [userId, t]);

  useEffect(() => {
    const seeded = accountCenterSnapshotFromSession(session);
    if (!seeded) return;
    setSnapshot((prev) => {
      if (!prev) return seeded;
      return {
        ...prev,
        user: {
          ...prev.user,
          avatarUrl: prev.user.avatarUrl ?? seeded.user.avatarUrl,
          profileBannerUrl: prev.user.profileBannerUrl ?? seeded.user.profileBannerUrl,
        },
      };
    });
  }, [session]);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return undefined;
    }
    const task = InteractionManager.runAfterInteractions(() => {
      void refreshAll();
    });
    return () => task.cancel();
  }, [userId, refreshAll]);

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
    if (page !== 'saved') return undefined;
    void loadSaved();
    const timer = setInterval(() => {
      void loadSaved();
    }, 30000);
    return () => clearInterval(timer);
  }, [page, loadSaved]);

  const openConnections = useCallback((segment: ProfileConnectionsSegment) => {
    setConnectionsInitialSegment(segment);
    pushYouPath(YOU_CONNECTIONS_PATH);
    setPage('connections');
  }, []);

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

  const applyQrScannerAuthFromDevices = useCallback(async (r: AuthSuccess) => {
    await saveAuthBundle({
      userId: r.userId,
      displayName: r.displayName,
      chatId: r.chatId,
      accessToken: r.accessToken,
      refreshToken: r.refreshToken,
      circleId: r.circleId,
      email: r.email,
      isVerified: r.isVerified,
      requiresCompletion: Boolean(r.requiresCompletion),
      needsOnboarding: Boolean(r.needsOnboarding),
      avatarUrl: r.avatarUrl ?? null,
      gender: r.gender ?? 'other',
      country: r.country ?? null,
    });
    setMemoryAccessToken(r.accessToken);
    setAuthSession({
      userId: r.userId,
      displayName: r.displayName,
      chatId: r.chatId,
      circleId: r.circleId,
      email: r.email,
      isVerified: r.isVerified,
      accessToken: r.accessToken,
      requiresCompletion: Boolean(r.requiresCompletion),
      needsOnboarding: Boolean(r.needsOnboarding),
      avatarUrl: r.avatarUrl ?? null,
      gender: r.gender ?? 'other',
      country: r.country ?? null,
    });
    setCurrentDeviceSessionId(getRefreshTokenSessionId(r.refreshToken));
    setLoadingSessions(true);
    try {
      setSessions(await fetchActiveSessions(r.userId));
    } catch {
      setSessions([]);
    } finally {
      setLoadingSessions(false);
    }
    setPage('home');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const initialPage = parseYouSubPage(window.location.pathname);
    if (initialPage === 'saved') {
      setPage('saved');
      void loadSaved();
    } else if (initialPage === 'connections') {
      setConnectionsInitialSegment('following');
      setPage('connections');
    } else if (initialPage === 'devices') {
      void loadSessions();
      setPage('devices');
    }
  }, [loadSaved, loadSessions]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const next = parseYouSubPage(window.location.pathname);
      if (next === 'saved') {
        setPage('saved');
        void loadSaved();
        return;
      }
      if (next === 'connections') {
        setPage('connections');
        return;
      }
      if (next === 'devices') {
        void loadSessions();
        setPage('devices');
        return;
      }
      if (
        next === 'home' &&
        (page === 'saved' || page === 'connections' || page === 'devices')
      ) {
        setPage('home');
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [page, loadSaved, loadSessions]);

  useEffect(() => {
    if (page !== 'devices') return undefined;
    let alive = true;
    void (async () => {
      const a = await loadStoredAuth();
      if (!alive) return;
      setCurrentDeviceSessionId(getRefreshTokenSessionId(a.refreshToken));
    })();
    return () => {
      alive = false;
    };
  }, [page]);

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

  const runSignOut = useCallback(async () => {
    setSigningOut(true);
    try {
      await Promise.resolve(onSignOut());
      setSignOutModalOpen(false);
    } catch (e) {
      console.warn('[profile] sign out', e);
      Alert.alert(t('settings.signOut'), e instanceof Error ? e.message : String(e));
    } finally {
      setSigningOut(false);
    }
  }, [onSignOut, t]);

  const handleAddAccountFromSettings = useCallback(async () => {
    const device = await canAddAnotherAccountOnDevice();
    if (!device.ok) {
      showAccountLimitAlert(device.reason);
      return;
    }
    const person = await canRegisterAnotherPersonAccount();
    if (!person.ok) {
      showAccountLimitAlert(person.reason);
      return;
    }
    const gate = await prepareNewAccountOnDevice();
    if (!gate.ok) {
      showAccountLimitAlert(gate.reason);
      return;
    }
    await onBeginNewAccount?.();
    setPage('home');
    setYouSection('drops');
  }, [onBeginNewAccount]);

  const handleDeleteAccountFromSettings = useCallback(() => {
    if (!userId) return;
    setDeleteAccountModalOpen(true);
  }, [userId]);

  const runDeleteAccountConfirmed = useCallback(async () => {
    if (!userId) return;
    setSigningOut(true);
    try {
      await deleteAccountApi(userId);
      setDeleteAccountModalOpen(false);
      await Promise.resolve(onSignOut());
    } catch (e) {
      Alert.alert(t('settings.deleteAccount'), e instanceof Error ? e.message : String(e));
    } finally {
      setSigningOut(false);
    }
  }, [onSignOut, t, userId]);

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
    async (next: {
      displayName?: string;
      avatarUrl?: string | null;
      profileBannerUrl?: string | null;
      bio?: string;
      email?: string | null;
    }) => {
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
        profileBannerUrl: next.profileBannerUrl ?? session.profileBannerUrl ?? null,
        gender: session.gender,
        country: session.country ?? stored.country ?? null,
      });
      setAuthSession({
        ...session,
        displayName: next.displayName ?? session.displayName,
        email: next.email ?? session.email,
        avatarUrl: next.avatarUrl ?? session.avatarUrl ?? null,
        profileBannerUrl: next.profileBannerUrl ?? session.profileBannerUrl ?? null,
      });
    },
    [session]
  );

  useEffect(() => {
    patchLocalSessionRef.current = patchLocalSession;
  }, [patchLocalSession]);

  const onChangeAvatar = useCallback(async () => {
    if (!userId || !snapshot) return;

    const commitAvatarFromUri = async (uri: string, width: number, height: number) => {
      const uploaded = await compressAndUploadPickedImage(uri, width, height);
      const out = await updateAccountProfile(userId, {
        displayName: snapshot.user.displayName,
        bio: snapshot.user.bio || '',
        avatarUrl: uploaded.publicUrl,
        gender: snapshot.user.gender,
        age: snapshot.user.age ?? null,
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
        age: snapshot.user.age ?? null,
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
      const nextBanner = out.profileBannerUrl ?? uploaded.publicUrl;
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                profileBannerUrl: nextBanner,
              },
            }
          : prev
      );
      if (session) {
        setAuthSession({ ...session, profileBannerUrl: nextBanner });
      }
      await patchLocalSession({ profileBannerUrl: nextBanner });
    } catch (e) {
      Alert.alert('Cover photo', e instanceof Error ? e.message : String(e));
    }
  }, [userId, snapshot, session, patchLocalSession]);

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
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.bg }}
        contentContainerStyle={[styles.wrap, { paddingBottom: scrollBottomInset }]}
      >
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
    return <PrivacyPolicyScreen onBack={backFromSettingsSub} theme={theme} />;
  }

  if (page === 'whatsNew') {
    return <WhatsNewScreen onBack={backFromSettingsSub} theme={theme} />;
  }

  if (page === 'crew') {
    return <CrewScreen onBack={backFromSettingsSub} theme={theme} />;
  }

  if (page === 'edit') {
    return (
      <EditProfileScreen
        displayName={snapshot.user.displayName}
        bio={snapshot.user.bio}
        avatarUrl={snapshot.user.avatarUrl}
        age={snapshot.user.age ?? null}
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
            gender: body.gender ?? snapshot.user.gender,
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
                    age: out.age ?? null,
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

  if (page === 'connections' && userId) {
    return (
      <ProfileConnectionsScreen
        key={`conn-${connectionsInitialSegment}`}
        userId={userId}
        initialSegment={connectionsInitialSegment}
        onBack={() => {
          pushYouPath(YOU_ROOT_PATH);
          setPage('home');
        }}
        onOpenUserProfile={(peerId) => {
          if (onOpenUserProfile) onOpenUserProfile(peerId);
          else Alert.alert('Profiles', 'Open people from the signed-in app to view a full profile.');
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

  if (page === 'secureChat') {
    return <SecureChatSettingsScreen onBack={backFromSettingsSub} />;
  }

  if (page === 'appearance') {
    return <AppearanceSettingsScreen onBack={backFromSettingsSub} />;
  }

  if (page === 'chatAppearance') {
    return <ChatAppearanceSettingsScreen theme={theme} onBack={backFromSettingsSub} />;
  }

  if (page === 'privacy') {
    return (
      <PrivacySettingsScreen
        onBack={backFromSettingsSub}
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
        onBack={backFromSettingsSub}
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

  if (page === 'phoneContacts') {
    return <PhoneContactsScreen onBack={backFromSettingsSub} />;
  }

  if (page === 'devices' && userId) {
    return (
      <DevicesSessionsScreen
        onBack={() => {
          if (settingsSubReturnRef.current === 'home' && Platform.OS === 'web') {
            pushYouPath(YOU_ROOT_PATH);
          }
          backFromSettingsSub();
        }}
        userId={userId}
        sessions={sessions}
        loadingSessions={loadingSessions}
        currentSessionId={currentDeviceSessionId}
        onReloadSessions={() => void loadSessions()}
        onLogoutAllDevices={async () => {
          await logoutAllDevices(userId);
          await loadSessions();
        }}
        onRevokeSession={async (sessionId) => {
          const selfId = getRefreshTokenSessionId((await loadStoredAuth()).refreshToken);
          await revokeSession(userId, sessionId);
          await loadSessions();
          const a = await loadStoredAuth();
          setCurrentDeviceSessionId(getRefreshTokenSessionId(a.refreshToken));
          if (sessionId === selfId) onSignOut();
        }}
        onApplyQrScannerAuth={applyQrScannerAuthFromDevices}
      />
    );
  }

  if (page === 'account') {
    return (
      <AccountCenterScreen
        onBack={backFromSettingsSub}
        email={snapshot.user.email}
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
      />
    );
  }

  if (page === 'adminContact') {
    return (
      <AdminContactScreen
        onBack={backFromSettingsSub}
        onStartLiveChat={() => {
          onOpenAdminLiveChat();
          setPage('home');
        }}
        onOpenAiSupport={() => {
          onOpenAiSupportFullScreen();
        }}
      />
    );
  }

  if (page === 'callHistory') {
    return <CallHistoryScreen onBack={backFromSettingsSub} />;
  }

  if (page === 'faq') {
    return <FaqScreen onBack={backFromSettingsSub} />;
  }

  if (page === 'circleGuide') {
    return <CircleGuideScreen theme={theme} onBack={backFromSettingsSub} />;
  }

  if (page === 'adminModeration') {
    return (
      <AdminModerationReportsScreen
        darkMode={mode === 'dark'}
        onBack={() => setPage('home')}
      />
    );
  }

  if (page === 'creatorStudioAdminReview') {
    return (
      <CreatorStudioAdminReviewScreen
        darkMode={mode === 'dark'}
        onBack={() => setPage('home')}
      />
    );
  }

  if (page === 'storage' && userId) {
    return (
      <StorageManagementScreen
        userId={userId}
        onBack={backFromSettingsSub}
        onRemoteMediaDeleted={() => void reloadSentMedia()}
      />
    );
  }

  if (page === 'creatorStudio' && userId) {
    return <CreatorStudioScreen userId={userId} theme={theme} onBack={() => setPage('home')} />;
  }

  if (page === 'circleStatus') {
    return (
      <SettingsScreenShell title={t('pref.circleStatus.section')} onBack={backFromSettingsSub}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 8, paddingBottom: 32 }}
          showsVerticalScrollIndicator={false}
        >
          <CircleAccountStatusSection
            theme={theme}
            accountSeed={session?.circleId ?? session?.userId ?? null}
            trustSessionUserId={session?.userId ?? null}
          />
        </ScrollView>
      </SettingsScreenShell>
    );
  }

  if (page === 'callSettings') {
    return (
      <CallSettingsScreen
        onBack={() => setPage('settings')}
        callPrefs={callPrefs}
        onPatch={(patch) => void persistCallPrefsPatch(patch)}
        onOpenCallHistory={() => {
          settingsSubReturnRef.current = 'callSettings';
          setPage('callHistory');
        }}
      />
    );
  }

  if (page === 'settings') {
    return (
      <>
        <SettingsHubScreen
          onBack={() => setPage('home')}
          appVersion={appVersion}
          signedIn={Boolean(userId)}
          logoutBusy={signingOut}
          onSignOutThisDevice={userId ? () => setSignOutModalOpen(true) : undefined}
          onLogoutAllDevices={
            userId
              ? async () => {
                  setSigningOut(true);
                  try {
                    await logoutAllDevices(userId);
                    await Promise.resolve(onSignOut());
                    setSignOutModalOpen(false);
                  } catch (e) {
                    Alert.alert(
                      t('settings.signOutAllDevices'),
                      e instanceof Error ? e.message : String(e),
                    );
                  } finally {
                    setSigningOut(false);
                  }
                }
              : undefined
          }
          powerSavingEnabled={powerSavingEnabled}
          onTogglePowerSaving={(next) => {
            setPowerSavingEnabled(next);
            void savePowerSavingEnabled(next);
          }}
          onOpenAppLanguage={() => setAppLangModalOpen(true)}
          onAccountCenterNavigate={() => openSettingsSub('account')}
          onConnectionsNavigate={userId ? () => openConnections('following') : undefined}
          onPhoneContactsNavigate={userId ? () => openSettingsSub('phoneContacts') : undefined}
          onPreviewPublicProfileNavigate={
            userId && onOpenUserProfile ? () => onOpenUserProfile(userId) : undefined
          }
          onPrivacyNavigate={() => openSettingsSub('privacy')}
          onSecureChatNavigate={() => openSettingsSub('secureChat')}
          onNotificationsNavigate={() => openSettingsSub('notifications')}
          onAppearanceNavigate={() => openSettingsSub('appearance')}
          onChatAppearanceNavigate={() => openSettingsSub('chatAppearance')}
          onCallSettingsNavigate={() => openSettingsSub('callSettings')}
          onDataStorageNavigate={() => {
            if (!userId) {
              Alert.alert(t('settings.storage'), t('settings.storageSignIn'));
              return;
            }
            openSettingsSub('storage');
          }}
          onDevicesNavigate={userId ? () => openSettingsSub('devices') : undefined}
          onCircleGuideNavigate={() => openSettingsSub('circleGuide')}
          onAdminContactNavigate={() => openSettingsSub('adminContact')}
          onFaqNavigate={() => openSettingsSub('faq')}
          onWhatsNewNavigate={() => openSettingsSub('whatsNew')}
          onCrewNavigate={() => openSettingsSub('crew')}
          onPrivacyPolicyNavigate={() => openSettingsSub('privacyPolicy')}
          onCircleStatusNavigate={() => openSettingsSub('circleStatus')}
          onAddAccount={userId && onBeginNewAccount ? () => handleAddAccountFromSettings() : undefined}
          onDeleteAccount={userId ? handleDeleteAccountFromSettings : undefined}
        />
        <SignOutConfirmModal
          visible={signOutModalOpen}
          title={t('settings.signOutConfirmTitle')}
          message={t('settings.signOutConfirmBody')}
          confirmLabel={t('settings.signOutThisDevice')}
          cancelLabel={t('settings.cancel')}
          busy={signingOut}
          onCancel={() => {
            if (!signingOut) setSignOutModalOpen(false);
          }}
          onConfirm={() => void runSignOut()}
        />
        <DeleteAccountConfirmModal
          visible={deleteAccountModalOpen}
          busy={signingOut}
          onClose={() => {
            if (!signingOut) setDeleteAccountModalOpen(false);
          }}
          onConfirmDelete={() => void runDeleteAccountConfirmed()}
        />
        <AppUiLanguagePickerModal
          visible={appLangModalOpen}
          onClose={() => setAppLangModalOpen(false)}
          onSelect={(lang) => void onPickAppUiLang(lang)}
        />
      </>
    );
  }

  const saveEditProfile = async (body: UpdateAccountProfileBody) => {
    if (!userId) return;
    const out = await updateAccountProfile(userId, {
      ...body,
      avatarUrl: body.avatarUrl ?? snapshot.user.avatarUrl,
      gender: body.gender ?? snapshot.user.gender,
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
              age: out.age ?? null,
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
  };

  const shell = (
    <ProfileYouShell activeSection={youSection} onSectionChange={setYouSection}>
      <ProfileYouBody
        section={youSection}
        userId={userId}
        theme={theme}
        topBar={{
          displayName: snapshot.user.displayName,
          circleId: snapshot.user.circleId,
          avatarUrl: youMedia.avatarUrl,
          gender: snapshot.user.gender,
          onBack: handleYouNavigateBack,
          onOpenSettings: () => setPage('settings'),
          hasNotificationDot: Boolean(snapshot.notifications.messages || snapshot.notifications.mentions),
          onBeginNewAccount,
          onAccountContextChanged: () => {
            setPage('home');
            setYouSection('drops');
            void refreshAll();
          },
        }}
        secondaryHeader={{
          displayName: snapshot.user.displayName,
          circleId: snapshot.user.circleId,
          isVerified: snapshot.user.isVerified,
          circleStatusHealthPercent,
          circlingCount: Math.max(0, Number(selfPublicProfile?.stats?.followingCount ?? 0)),
          circledByCount: Math.max(0, Number(selfPublicProfile?.stats?.followersCount ?? 0)),
          avatarUrl: youMedia.avatarUrl,
          profileBannerUrl: youMedia.profileBannerUrl,
          profileAccent: snapshot.user.profileAccent,
          gender: snapshot.user.gender,
          onChangeAvatar: () => void onChangeAvatar(),
          onChangeCover: () => void onChangeCover(),
          onPressCircling: userId ? () => openConnections('following') : undefined,
          onPressCircledBy: userId ? () => openConnections('followers') : undefined,
        }}
        statusAccountSeed={circleStatusSeed}
        onOpenNoteComposer={onOpenNoteComposer}
        onOpenFriendsNotesFeed={onOpenFriendsNotesFeed}
        onRequestSavedDrops={loadSaved}
        edit={{
          displayName: snapshot.user.displayName,
          bio: snapshot.user.bio,
          avatarUrl: snapshot.user.avatarUrl,
          age: snapshot.user.age ?? null,
          profileBannerUrl: snapshot.user.profileBannerUrl ?? '',
          profileAccent: snapshot.user.profileAccent ?? '',
          profileLocation: snapshot.user.profileLocation ?? '',
          profileLanguages: snapshot.user.profileLanguages ?? '',
          profileInterests: snapshot.user.profileInterests ?? '',
          profilePurpose: snapshot.user.profilePurpose ?? '',
          profileOccupation: snapshot.user.profileOccupation ?? '',
          profileRelationship: snapshot.user.profileRelationship ?? '',
          profileWebsite: snapshot.user.profileWebsite ?? '',
          onSave: saveEditProfile,
        }}
        savedDrops={{
          loading: savedLoading,
          error: savedError,
          items: savedDrops,
          userId,
          viewerDisplayName: snapshot.user.displayName || 'Circle user',
          viewerAvatarUrl: snapshot.user.avatarUrl || null,
          onToggleSave: async (postId) => {
            if (!userId) return;
            const saved = await toggleDropSaveApi(userId, postId);
            if (!saved) {
              setSavedDrops((prev) => prev.filter((p) => p.id !== postId));
            } else {
              setSavedDrops((prev) =>
                prev.map((p) => (p.id === postId ? { ...p, savedByMe: true } : p))
              );
            }
          },
        }}
      />
    </ProfileYouShell>
  );

  return (
    <>
      <View
        style={[
          styles.youShellWrap,
          desktopYouColumn && styles.wrapDesktopColumn,
          desktopMainPane && styles.youShellMainPane,
        ]}
      >
        {shell}
      </View>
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
  wrap: { paddingTop: 0, paddingHorizontal: 0, gap: 0 },
  youShellWrap: { flex: 1 },
  /** Third column in Telegram-style desktop shell — fill remaining width. */
  youShellMainPane: {
    flex: 1,
    width: '100%',
    maxWidth: '100%',
    alignSelf: 'stretch',
  },
  youHomeBody: {
    paddingHorizontal: 16,
  },
  wrapDesktopColumn: {
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  sectionAfterHeader: { marginTop: 16 },
  /** Cancel page horizontal padding so profile hero spans full viewport width. */
  profileHeaderEdgeToEdge: { marginHorizontal: 0, width: '100%' },
  profileHeaderDesktop: { maxWidth: 560, alignSelf: 'center', width: '100%' },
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
  sectionLabelWrap: {
    marginTop: 4,
    marginBottom: 6,
    marginLeft: 2,
    alignSelf: 'stretch',
  },
  /** Web: headings are labels only — no pointer grab, selection, or I-beam cursor. */
  sectionLabelWrapWeb: {
    // @ts-expect-error RN-Web only
    userSelect: 'none',
    cursor: 'default',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  sectionLabelSup: {
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0,
    lineHeight: 14,
    marginLeft: 3,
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
  callsSwitchRow: { justifyContent: 'space-between' },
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
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    marginHorizontal: 4,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 10,
    paddingVertical: 16,
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#b91c1c',
  },
  appVersionFooter: {
    marginTop: 8,
    alignItems: 'center',
  },
  appVersionMeta: {
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
});
