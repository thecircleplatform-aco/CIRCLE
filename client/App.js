import 'react-native-gesture-handler';
import 'react-native-reanimated';
import './setup-reanimated-web.js';
import { useAppInitialization, AppPhase } from './hooks/useAppInitialization';
import { PhaseWrapper } from './components/PhaseWrapper';
import { ToastContainer } from './components/ToastContainer';
import { CircleAlertHost } from './components/CircleAlertHost';
import { BottomSheetModalProviderGate } from './components/BottomSheetModalProviderGate';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Alert, AppState, InteractionManager, Platform, StyleSheet, Text, View } from 'react-native';
import {
  ensureExpoAvEnabled,
  prepareExpoAvForBackground,
  releaseAllExpoSounds,
  shutdownExpoAvBeforeHostDestroy,
} from './lib/safeExpoAudio';
import {
  chatPathForRoute,
  circleHubPath,
  parseCircleHubRoute,
  parsePrivateCircleHubRoute,
  privateCircleHubPath,
  parseChatRoute,
  parseMessageThreadRoute,
  messageThreadPath,
  normalizeWebLocationPath,
  parseProfileShareRoute,
  parseProfileUserRoute,
  parseReportUserRoute,
  parseShellTabFromAnyPath,
  profilePathForUserId,
  profileSharePathForUserId,
  readInitialChatRoute,
  reportPathForUserId,
  shellPathForTab,
  parseOpenCircleId,
  AI_SUPPORT_SESSION_ID,
  isAiSupportShellPath,
} from './lib/chatRoute';
import { miniCircleKindFromRowId, aiAssistantTargetFromMiniKind } from './lib/miniCircleRoutes';
import {
  CIRCLE_BROADCAST_KIND,
  isOfficialBroadcastDmRowId,
} from './lib/officialBroadcast';
import { prepareChatApiSession } from './lib/circleSession';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getAuthSnapshot, setAuthSession, useAuthStore } from './hooks/useAuthStore';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { clearRegisteredPushFromServer, startCirclePushListeners } from './lib/circlePush';
import { DmP2pCallShellGate } from './calls/DmP2pCallShellGate';
import { clearAuthBundle, ensureSession, getMemoryAccessToken, loadStoredAuth, setMemoryAccessToken, signOutCircleLocal, subscribeAuthInvalid } from './lib/circleSession';
import { setChatOpenFromPushListener } from './lib/pushNavigationBus';
import { setPushReplyListener } from './lib/pushReplyBus';
import { postMessage } from './lib/circleMessagesApi';
import { CircleDeepLinkListener } from './lib/circleDeepLinks';
import { useSystemColorScheme } from './hooks/useSystemColorScheme';
import { saveThemePref } from './lib/themePref';
import { getNavigationState, goToRoomsAndRequestDmDirectVoice, focusExploreCircle, setActiveTab, useNavigationStore } from './hooks/useNavigationStore';
import {
  clearAppShellNavigation,
  clearShellNavBootSnapshot,
  getShellNavBootSnapshot,
  isPersistableShellPhase,
  writeAppShellNavigationMemory,
} from './lib/appShellNavigationStorage';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import { StudioPreviewBridge } from './components/studio/StudioPreviewBridge';
import { StudioPickBridge } from './components/studio/StudioPickBridge';
import AuthGate from './components/AuthGate';
import { QrLoginDeepLinkListener } from './components/auth/QrLoginDeepLinkListener';
import AppBootOverlay from './components/AppBootOverlay';
import CircleBootSplash from './components/CircleBootSplash';
import SplashSystem from './components/web/splash/SplashSystem';
import UpdateManager from './components/web/UpdateManager';
import WebPushOnboarding from './components/web/WebPushOnboarding';
import MobileWebInstallGate from './components/web/MobileWebInstallGate';
import { captureInstallGateTestFlagFromUrl } from './lib/web/mobileWebInstallGate';
import { useWebBootExperience } from './hooks/useWebBootExperience';
import { devFastWebBoot, fastNativeBoot } from './lib/devFastBoot';
import { shouldUseDesktopChatsSplit } from './lib/desktopChatsLayout';
import { dismissWebStaticBootSplash } from './lib/web/loadingShell';
import { syncWebBootTheme } from './lib/web/bootTheme';
import { registerWebServiceWorker } from './lib/web/updateManager';
import {
  registerWebPushSubscription,
  startWebPushNavigationBridge,
  unregisterWebPushSubscription,
} from './lib/web/pushNotificationService';
import './lib/web/touchFeedback.web';
import { applyScrollOptimizations } from './lib/applyScrollOptimizations';
import { applyWebSmoothScroll } from './lib/webSmoothScroll';
import { ensureNativeCircleMediaLayout } from './lib/circleMediaFolders';
import { prefetchRealtimeVoiceWorkerUrl } from './lib/realtimeVoiceApi';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { SecureChatProvider } from './components/secureChat/SecureChatProvider';
import { PremiumExperienceProvider } from './providers/PremiumExperienceProvider';
import { MobileDevTools } from './components/dev/MobileDevTools';
import { CircleLiveRoomOverlay, CircleLiveRoomProvider } from './src/rooms';
import { isAdminWebPath } from './lib/chatRoute';
import { redirectToAdminWeb } from './lib/adminWebOrigin';

// React DevTools auto-connect stalls Android dev builds (retries to :8097). Opt in only:
// EXPO_PUBLIC_CIRCLE_REACT_DEVTOOLS=1 + adb reverse tcp:8097 tcp:8097
if (
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  Platform.OS !== 'web' &&
  process.env.EXPO_PUBLIC_CIRCLE_REACT_DEVTOOLS === '1'
) {
  try {
    require('react-devtools-core').connectToDevTools({ host: 'localhost', port: 8097 });
  } catch {
    /* optional */
  }
}

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions(
  fastNativeBoot ? { fade: false, duration: 0 } : { fade: true, duration: 280 }
);
applyScrollOptimizations();
applyWebSmoothScroll();

function pushWebPath(pathname) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== pathname) {
    window.history.pushState({}, '', pathname);
  }
}

/** Web: main shell URL matches bottom tab (`/chats/circles`, `/you`, …). */
function pushShellTabPathFromStore() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const path = shellPathForTab(getNavigationState().activeTab);
  if (window.location.pathname !== path) window.history.pushState({}, '', path);
}

function replaceShellTabPathFromStore() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  window.history.replaceState({}, '', shellPathForTab(getNavigationState().activeTab));
}

function desktopChatsSplitActive() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return shouldUseDesktopChatsSplit(window.innerWidth);
}

function syncShellTabFromLocationUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const tab = parseShellTabFromAnyPath(window.location.pathname);
  if (!tab) return false;
  setActiveTab(tab);
  return true;
}

function webAuthPhaseForPath() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'auth';
  const pathname = (window.location.pathname || '/').replace(/\/$/, '').toLowerCase();
  if (pathname === '/login' || pathname === '/signup' || pathname === '/register') return 'auth';
  return 'auth';
}

class RootErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }

  static getDerivedStateFromError(err) {
    return { err };
  }

  componentDidCatch(err, info) {
    console.error('[circle] render error', err, info?.componentStack);
  }

  render() {
    if (this.state.err) {
      return (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Circle could not start</Text>
          <Text style={styles.errorBody}>{String(this.state.err?.message || this.state.err)}</Text>
          <Text style={styles.errorHint}>
            {Platform.OS === 'web'
              ? 'Open the browser devtools console for the full stack.'
              : 'Tap the DEV button (bottom-right) for reload and the Expo dev menu.'}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  if (Platform.OS === 'web') captureInstallGateTestFlagFromUrl();
  const {
    phase,
    setPhase,
    isReady,
    bootSplashState,
    themeMode,
    setThemeMode,
    resolvedThemeMode,
    session,
  } = useAppInitialization();

  const isAuthenticated = Boolean(session?.accessToken && session?.userId);
  const { activeTab } = useNavigationStore();
  const shellNavBootAppliedRef = useRef(false);
  const webBoot = useWebBootExperience({
    isReady,
    isAuthenticated,
    initSplashState: bootSplashState,
  });

  const [authGateKey, setAuthGateKey] = useState(0);
  const [launchOverlayVisible, setLaunchOverlayVisible] = useState(false);
  const [chatRoute, setChatRoute] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = normalizeWebLocationPath(window.location.pathname);
      const thread = parseMessageThreadRoute(path);
      if (thread) return { mode: thread.mode, targetId: thread.targetId };
    }
    return readInitialChatRoute();
  });
  const [profileShareUserId, setProfileShareUserId] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return parseProfileShareRoute(window.location.pathname);
  });
  const [profileUserId, setProfileUserId] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return parseProfileShareRoute(window.location.pathname) || parseProfileUserRoute(window.location.pathname);
  });
  const profileExitRef = useRef({ type: 'home' });
  const [reportTargetUserId, setReportTargetUserId] = useState(null);
  const [circlePageSlug, setCirclePageSlug] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') return parseCircleHubRoute(window.location.pathname);
    return null;
  });
  const [privateCircleHubId, setPrivateCircleHubId] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') return parsePrivateCircleHubRoute(window.location.pathname);
    return null;
  });
  const [reportMessageMeta, setReportMessageMeta] = useState(null);
  const [editContactUserId, setEditContactUserId] = useState(null);
  const [noteComposerTargetId, setNoteComposerTargetId] = useState(null);
  const [miniCircleKind, setMiniCircleKind] = useState(null);
  const [focusMessageId, setFocusMessageId] = useState(null);
  const reportExitRef = useRef({ type: 'home', profileUserId: null });
  const editContactExitRef = useRef({ type: 'home', profileUserId: null });
  const noteComposerExitRef = useRef({ type: 'profile', profileUserId: null });
  const friendsNotesExitRef = useRef({ type: 'profile', profileUserId: null });
  const [hasExplicitChatRoute, setHasExplicitChatRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    const path = normalizeWebLocationPath(window.location.pathname);
    return parseChatRoute(path) != null || parseMessageThreadRoute(path) != null;
  });
  const [threadNav, setThreadNav] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const parsed = parseMessageThreadRoute(window.location.pathname);
    if (!parsed) return null;
    return {
      chatRoute: { mode: parsed.mode, targetId: parsed.targetId },
      messageId: parsed.messageId,
      rootMessage: null,
      chatId: null,
      seedMessages: [],
    };
  });

  const systemColorScheme = useSystemColorScheme();
  const [webLaunchSplash, setWebLaunchSplash] = useState(Platform.OS === 'web' && !devFastWebBoot);

  // Swap native splash for React boot canvas as soon as JS mounts (don't wait for isReady).
  useLayoutEffect(() => {
    if (Platform.OS === 'web') return;
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      void import('./lib/notoEmojiDeviceCache').then((m) => m.initNotoEmojiDeviceCache());
    });
    return () => task.cancel();
  }, []);

  useEffect(() => {
    if (devFastWebBoot && Platform.OS === 'web') {
      dismissWebStaticBootSplash();
    }
  }, []);

  useEffect(() => {
    if (isReady && Platform.OS !== 'web') {
      setLaunchOverlayVisible(true);
    }
  }, [isReady]);

  useLayoutEffect(() => {
    if (Platform.OS === 'web') return;
    if (fastNativeBoot && isReady) {
      void SplashScreen.hideAsync().catch(() => {});
      return;
    }
    if (!launchOverlayVisible) return;
    void SplashScreen.hideAsync().catch(() => {});
  }, [launchOverlayVisible, isReady]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isReady) return;
    dismissWebStaticBootSplash();
    if (devFastWebBoot) {
      setWebLaunchSplash(false);
      return undefined;
    }
    const t = setTimeout(() => setWebLaunchSplash(false), 120);
    return () => clearTimeout(t);
  }, [isReady]);

  useEffect(() => {
    if (Platform.OS === 'web' || !isReady || !isAuthenticated || phase === 'auth') return;
    if (shellNavBootAppliedRef.current) return;
    const bootNav = getShellNavBootSnapshot();
    if (!bootNav) return;
    shellNavBootAppliedRef.current = true;
    setChatRoute(bootNav.chatRoute);
    setHasExplicitChatRoute(bootNav.phase === 'chat' || bootNav.phase === 'chatThread');
    if (bootNav.phase === 'chatThread' && bootNav.threadMessageId) {
      setThreadNav({
        chatRoute: bootNav.chatRoute,
        messageId: bootNav.threadMessageId,
        rootMessage: null,
        chatId: null,
        seedMessages: [],
      });
    }
    clearShellNavBootSnapshot();
  }, [isReady, isAuthenticated, phase]);

  useEffect(() => {
    if (Platform.OS === 'web' || !isAuthenticated || !session?.userId) return;
    if (!isPersistableShellPhase(phase)) return;
    writeAppShellNavigationMemory(session.userId, {
      activeTab,
      phase,
      chatRoute,
      threadMessageId:
        phase === 'chatThread' && threadNav?.messageId ? threadNav.messageId : null,
      savedAt: Date.now(),
    });
  }, [activeTab, phase, chatRoute, threadNav?.messageId, threadNav?.chatRoute, isAuthenticated, session?.userId]);

  useEffect(() => {
    if (Platform.OS === 'web' || !launchOverlayVisible) return;
    const t = setTimeout(() => setLaunchOverlayVisible(false), 720);
    return () => clearTimeout(t);
  }, [launchOverlayVisible]);

  const handleSignOutFromChat = useCallback(async () => {
    const bearer = getMemoryAccessToken();
    const signedOutUserId = getAuthSnapshot()?.session?.userId ?? null;
    // Never block sign-out on push cleanup (WebView2 service worker can hang).
    void clearRegisteredPushFromServer(bearer).catch(() => {});
    if (Platform.OS === 'web') {
      void unregisterWebPushSubscription(bearer ?? '').catch(() => {});
    }
    try {
      await signOutCircleLocal(signedOutUserId);
    } catch (e) {
      console.warn('[app] sign out', e);
      try {
        await clearAuthBundle();
      } catch {
        /* ignore */
      }
      setMemoryAccessToken(null);
      setAuthSession(null);
    }
    void clearAppShellNavigation(signedOutUserId);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/login');
    } else {
      pushWebPath('/login');
    }
    setPhase('auth');
    setAuthGateKey((k) => k + 1);
  }, [setPhase]);

  const handleBeginNewAccount = useCallback(async () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/signup');
    } else {
      pushWebPath('/signup');
    }
    setPhase('auth');
    setAuthGateKey((k) => k + 1);
  }, [setPhase]);

  const openAiSupportFullScreen = useCallback(() => {
    setChatRoute({ mode: 'ai', targetId: 'ai-support' });
    setHasExplicitChatRoute(true);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      pushWebPath(chatPathForRoute({ mode: 'ai', targetId: 'ai-support' }));
    }
    if (desktopChatsSplitActive()) {
      setActiveTab('chats');
      setPhase('home');
      return;
    }
    setPhase('chat');
  }, [setPhase]);

  const openAiAssistantChat = useCallback(
    (targetId) => {
      const route = { mode: 'ai', targetId: String(targetId || '').trim() };
      if (!route.targetId) return;
      setMiniCircleKind(null);
      setChatRoute(route);
      setHasExplicitChatRoute(true);
      if (Platform.OS === 'web') pushWebPath(chatPathForRoute(route));
      if (desktopChatsSplitActive()) {
        setActiveTab('chats');
        setPhase('home');
        return;
      }
      setPhase('chat');
    },
    [setPhase]
  );

  const openMiniCircleFromMart = useCallback(
    (kind) => {
      setMiniCircleKind(kind);
      setPhase('miniCircle');
    },
    [setPhase]
  );

  const openMessageThreadFromChat = useCallback(
    (payload) => {
      const route = payload.chatRoute ?? { mode: chatRoute.mode, targetId: chatRoute.targetId };
      setThreadNav({
        chatRoute: route,
        messageId: payload.messageId,
        rootMessage: payload.rootMessage ?? null,
        chatId: payload.chatId ?? null,
        seedMessages: payload.seedMessages ?? [],
      });
      setChatRoute(route);
      setHasExplicitChatRoute(true);
      if (Platform.OS === 'web') {
        pushWebPath(messageThreadPath(route, payload.messageId));
      }
      setPhase('chatThread');
    },
    [chatRoute.mode, chatRoute.targetId, setPhase]
  );

  const openChatAtMessage = useCallback(
    (payload) => {
      const route = payload.chatRoute ?? { mode: chatRoute.mode, targetId: chatRoute.targetId };
      setFocusMessageId(payload.messageId);
      setChatRoute(route);
      setHasExplicitChatRoute(true);
      setMiniCircleKind(null);
      if (Platform.OS === 'web') {
        pushWebPath(chatPathForRoute(route));
      }
      if (desktopChatsSplitActive()) {
        setActiveTab('chats');
        setPhase('home');
        return;
      }
      setPhase('chat');
    },
    [chatRoute.mode, chatRoute.targetId, setPhase]
  );

  const openSavedMessagesCircle = useCallback(() => {
    setMiniCircleKind('save_messages');
    setPhase('miniCircle');
  }, [setPhase]);

  const openMartTab = useCallback(() => {
    setActiveTab('mart');
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      pushWebPath(shellPathForTab('mart'));
    }
    setPhase('home');
  }, [setPhase]);

  const closeMessageThread = useCallback(() => {
    const returnRoute = threadNav?.chatRoute ?? chatRoute;
    setThreadNav(null);
    setChatRoute(returnRoute);
    setHasExplicitChatRoute(true);
    if (Platform.OS === 'web') {
      pushWebPath(chatPathForRoute(returnRoute));
    }
    if (desktopChatsSplitActive()) {
      setActiveTab('chats');
    }
    setPhase(desktopChatsSplitActive() ? 'home' : 'chat');
  }, [chatRoute, threadNav, setPhase]);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const base = prev === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : prev;
      const next = base === 'dark' ? 'light' : 'dark';
      void saveThemePref(next);
      if (Platform.OS === 'web') syncWebBootTheme(next);
      return next;
    });
  }, [systemColorScheme, setThemeMode]);

  const setShellMode = useCallback((next) => {
    const m = next === 'system' ? 'system' : next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
    if (Platform.OS === 'web') {
      const resolved = m === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : m;
      syncWebBootTheme(resolved);
    }
  }, [setThemeMode, systemColorScheme]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    if (isAdminWebPath(window.location.pathname)) {
      redirectToAdminWeb();
    }
    return undefined;
  }, []);

  const onWebAuthenticated = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const pathname = window.location.pathname;
      if (isAdminWebPath(pathname)) {
        redirectToAdminWeb(pathname);
        return;
      }
      const shareId = parseProfileShareRoute(pathname);
      if (shareId) { profileExitRef.current = { type: 'home' }; setProfileShareUserId(shareId); setProfileUserId(shareId); setPhase('profileShare'); return; }
      const reportId = parseReportUserRoute(pathname);
      if (reportId) { reportExitRef.current = { type: 'home', profileUserId: null }; setReportTargetUserId(reportId); setReportMessageMeta(null); setPhase('report'); return; }
      const profileId = parseProfileUserRoute(pathname);
      if (profileId) { profileExitRef.current = { type: 'home' }; setProfileShareUserId(null); setProfileUserId(profileId); setPhase('profile'); return; }
      const circleHubSlugAuth = parseCircleHubRoute(pathname);
      if (circleHubSlugAuth) { setCirclePageSlug(circleHubSlugAuth); setPhase('circlePage'); return; }
      const pcHubAuth = parsePrivateCircleHubRoute(pathname);
      if (pcHubAuth) { setPrivateCircleHubId(pcHubAuth); setPhase('privateCircleHub'); return; }
      if (isAiSupportShellPath(pathname)) {
        setChatRoute({ mode: 'ai', targetId: 'ai-support' });
        setHasExplicitChatRoute(true);
        setPhase('chat');
        return;
      }
      const shellTabAuth = parseShellTabFromAnyPath(pathname);
      if (shellTabAuth) setActiveTab(shellTabAuth);
    }
    setPhase('home');
  }, [setPhase]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    setChatOpenFromPushListener((route) => {
      if (route.mode === 'privateCircle') {
        setPrivateCircleHubId(route.targetId);
        setPhase('privateCircleHub');
        return;
      }
      setChatRoute(route);
      setActiveTab('chats');
      setPhase('chat');
    });
    const stop = startCirclePushListeners();
    return () => { stop(); setChatOpenFromPushListener(null); };
  }, [setPhase]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    setPushReplyListener(({ chatId, text }) => {
      const uid = getAuthSnapshot()?.session?.userId;
      if (!uid || !chatId || !text.trim()) return;
      void postMessage(uid, chatId, { type: 'text', text: text.trim() }).catch((e) => {
        console.warn('[push-reply]', e instanceof Error ? e.message : e);
      });
    });
    return () => setPushReplyListener(null);
  }, []);

  /** Desktop WebView2 loads `/index.html` — normalize before any route parsing. */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const norm = normalizeWebLocationPath(window.location.pathname);
    if (norm !== window.location.pathname) {
      window.history.replaceState({}, '', norm);
    }
    return undefined;
  }, []);

  /** Old bookmarks at `/` → explicit tab path so the shell always has a named route. */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    if (phase !== 'home') return undefined;
    const p = normalizeWebLocationPath(window.location.pathname).replace(/\/$/, '') || '/';
    if (p !== '/') return undefined;
    replaceShellTabPathFromStore();
  }, [phase]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const pathname = window.location.pathname;
      const norm = (pathname || '/').replace(/\/$/, '').toLowerCase() || '/';
      if (
        norm === '/login' ||
        norm === '/signup' ||
        norm === '/register' ||
        norm === '/forgot-password' ||
        norm.startsWith('/reset-password')
      ) {
        setPhase('auth');
        return;
      }
      if (isAdminWebPath(pathname)) {
        redirectToAdminWeb(pathname);
        return;
      }
      const shareId = parseProfileShareRoute(pathname);
      if (shareId) {
        setProfileShareUserId(shareId);
        setProfileUserId(shareId);
        setPhase('profileShare');
        return;
      }
      setProfileShareUserId(null);
      const reportPop = parseReportUserRoute(pathname);
      if (reportPop) {
        reportExitRef.current = { type: 'home', profileUserId: null };
        setReportTargetUserId(reportPop);
        setReportMessageMeta(null);
        setPhase('report');
        return;
      }
      setReportTargetUserId(null);
      setReportMessageMeta(null);
      const profileId = parseProfileUserRoute(pathname);
      if (profileId) {
        setProfileUserId(profileId);
        setPhase('profile');
        return;
      }
      setProfileUserId(null);
      const circleHubPop = parseCircleHubRoute(pathname);
      if (circleHubPop) {
        setCirclePageSlug(circleHubPop);
        setPhase('circlePage');
        return;
      }
      setCirclePageSlug(null);
      const pcHubPop = parsePrivateCircleHubRoute(pathname);
      if (pcHubPop) {
        setPrivateCircleHubId(pcHubPop);
        setPhase('privateCircleHub');
        return;
      }
      setPrivateCircleHubId(null);
      if (isAiSupportShellPath(pathname)) {
        setChatRoute({ mode: 'ai', targetId: 'ai-support' });
        setHasExplicitChatRoute(true);
        setPhase('chat');
        return;
      }
      const shellPop = parseShellTabFromAnyPath(pathname);
      if (shellPop) {
        setActiveTab(shellPop);
        setHasExplicitChatRoute(false);
        setChatRoute({ mode: 'circle', targetId: 'main' });
        setPhase('home');
        return;
      }
      const threadPop = parseMessageThreadRoute(pathname);
      if (threadPop) {
        setHasExplicitChatRoute(true);
        setChatRoute({ mode: threadPop.mode, targetId: threadPop.targetId });
        setThreadNav((prev) => ({
          chatRoute: { mode: threadPop.mode, targetId: threadPop.targetId },
          messageId: threadPop.messageId,
          rootMessage: prev?.messageId === threadPop.messageId ? prev.rootMessage : null,
          chatId: prev?.messageId === threadPop.messageId ? prev.chatId : null,
          seedMessages: prev?.messageId === threadPop.messageId ? prev.seedMessages : [],
        }));
        setPhase('chatThread');
        return;
      }
      setThreadNav(null);
      const next = parseChatRoute(pathname);
      setHasExplicitChatRoute(next != null);
      setChatRoute(next || { mode: 'circle', targetId: 'main' });
      setPhase((curr) => {
        if (next) {
          if (desktopChatsSplitActive()) {
            setActiveTab('chats');
            return 'home';
          }
          return 'chat';
        }
        if (isAdminWebPath(pathname)) {
          redirectToAdminWeb(pathname);
          return curr;
        }
        if (curr === 'chat' || curr === 'chatThread' || curr === 'home') return 'home';
        return webAuthPhaseForPath();
      });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onBip = (e) => {
      e.preventDefault();
      window.__circleDeferredInstall = e;
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  useEffect(() => {
    void prefetchRealtimeVoiceWorkerUrl();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    void ensureExpoAvEnabled();
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void ensureExpoAvEnabled();
      } else if (next === 'background') {
        void shutdownExpoAvBeforeHostDestroy();
      } else if (next === 'inactive') {
        void prepareExpoAvForBackground();
      }
    });
    return () => {
      sub.remove();
      void shutdownExpoAvBeforeHostDestroy();
    };
  }, []);

  const prevPhaseRef = useRef(phase);
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;
    if (Platform.OS === 'web') return;
    const wasChat = prev === 'chat' || prev === 'chatThread';
    const isChat = phase === 'chat' || phase === 'chatThread';
    if (wasChat && !isChat) {
      void releaseAllExpoSounds();
    }
  }, [phase]);

  useEffect(() => {
    if (Platform.OS !== 'web' || devFastWebBoot) return undefined;
    return registerWebServiceWorker();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return startWebPushNavigationBridge();
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isReady || phase !== 'home' || !session?.accessToken) return;
    void registerWebPushSubscription(session.accessToken);
  }, [isReady, phase, session?.accessToken]);


  if (!isReady) {
    if (Platform.OS === 'web' && !devFastWebBoot) {
      return (
        <SafeAreaProvider>
          <SplashSystem
            state={webBoot.online ? bootSplashState : 'offline'}
            colorMode={resolvedThemeMode}
            visible
          />
        </SafeAreaProvider>
      );
    }
    return (
      <SafeAreaProvider>
        <View style={styles.root}>
          <CircleBootSplash
            mode={resolvedThemeMode === 'dark' ? 'dark' : 'light'}
            showVersion
            showProgress={false}
          />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <RootErrorBoundary>
      <StudioPreviewBridge>
      <StudioPickBridge>
      <SafeAreaProvider>
        <PremiumExperienceProvider>
        <GestureHandlerRootView
          style={[
            styles.root,
            Platform.OS === 'web' && {
              backgroundColor: resolvedThemeMode === 'dark' ? '#000000' : '#ffffff',
            },
          ]}
        >
          <AppUiLocaleProvider>
            <BottomSheetModalProviderGate>
              <SecureChatProvider enabled={phase !== 'auth'}>
              <CircleLiveRoomProvider>
              <View style={styles.flex}>
                <PhaseWrapper visible={phase === 'auth'}>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    <AuthGate key={authGateKey} onAuthenticated={onWebAuthenticated} />
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'home'}>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const AppShell = require('./components/AppShell').default;
                      return (
                        <AppShell
                          onOpenCircle={(id) => {
                            if (isOfficialBroadcastDmRowId(id) || id === 'private-circle:circle-official-channel') {
                              setMiniCircleKind(CIRCLE_BROADCAST_KIND);
                              setPhase('miniCircle');
                              return;
                            }
                            const miniKind = miniCircleKindFromRowId(id);
                            if (miniKind) {
                              const aiTarget = aiAssistantTargetFromMiniKind(miniKind);
                              if (aiTarget) {
                                openAiAssistantChat(aiTarget);
                                return;
                              }
                              setMiniCircleKind(miniKind);
                              setPhase('miniCircle');
                              return;
                            }
                            if (id.startsWith('private-circle:')) {
                              const pcId = id.slice('private-circle:'.length);
                              setPrivateCircleHubId(pcId);
                              if (Platform.OS === 'web') pushWebPath(privateCircleHubPath(pcId));
                              setPhase('privateCircleHub');
                              return;
                            }
                            const route = parseOpenCircleId(id);
                            if (!route) return;
                            setChatRoute(route);
                            if (Platform.OS === 'web') pushWebPath(chatPathForRoute(route));
                            if (desktopChatsSplitActive()) {
                              setActiveTab('chats');
                              setPhase('home');
                              return;
                            }
                            setPhase('chat');
                          }}
                          onOpenUserProfile={(uid) => { profileExitRef.current = { type: 'home' }; if (Platform.OS === 'web') pushWebPath(profilePathForUserId(uid)); setProfileUserId(uid); setPhase('profile'); }}
                          onOpenReportUser={(uid) => { reportExitRef.current = { type: 'home' }; pushWebPath(reportPathForUserId(uid)); setReportTargetUserId(uid); setPhase('report'); }}
                          onOpenMessageThread={openMessageThreadFromChat}
                          onOpenChatAtMessage={openChatAtMessage}
                          onOpenSavedMessagesCircle={openSavedMessagesCircle}
                          onOpenMart={openMartTab}
                          onSignOut={handleSignOutFromChat}
                          onBeginNewAccount={handleBeginNewAccount}
                          onOpenAiSupportFullScreen={openAiSupportFullScreen}
                          onOpenAiAssistantChat={openAiAssistantChat}
                          onOpenMiniCircle={openMiniCircleFromMart}
                          onOpenNoteComposer={() => {
                            const uid = session?.userId;
                            if (!uid) return;
                            noteComposerExitRef.current = { type: 'home', profileUserId: null };
                            setNoteComposerTargetId(uid);
                            setPhase('noteComposer');
                          }}
                          onOpenFriendsNotesFeed={() => {
                            friendsNotesExitRef.current = { type: 'home', profileUserId: null };
                            setPhase('friendsNotes');
                          }}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'chat'}>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const ChatScreen = require('./screens/ChatScreen').default;
                      return (
                        <ChatScreen
                          key={`${chatRoute.mode}:${chatRoute.targetId}`}
                          mode={chatRoute.mode}
                          targetId={chatRoute.targetId}
                          focusMessageId={focusMessageId}
                          onFocusMessageHandled={() => setFocusMessageId(null)}
                          onOpenSavedMessagesCircle={openSavedMessagesCircle}
                          onOpenMart={openMartTab}
                          darkMode={resolvedThemeMode === 'dark'}
                          onToggleTheme={toggleTheme}
                          onSignOut={handleSignOutFromChat}
                          onGoHome={() => {
                            setActiveTab('chats');
                            if (Platform.OS === 'web') pushWebPath(shellPathForTab('chats'));
                            setPhase('home');
                          }}
                          onOpenUserProfile={(uid) => { profileExitRef.current = { type: 'chat' }; if (Platform.OS === 'web') pushWebPath(profilePathForUserId(uid)); setProfileUserId(uid); setPhase('profile'); }}
                          onOpenMessageThread={(payload) => openMessageThreadFromChat(payload)}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'chatThread'} elevated>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {threadNav ? (
                      (() => {
                        const MessageThreadScreen = require('./screens/MessageThreadScreen').default;
                        return (
                          <MessageThreadScreen
                            mode={threadNav.chatRoute.mode}
                            targetId={threadNav.chatRoute.targetId}
                            messageId={threadNav.messageId}
                            chatId={threadNav.chatId}
                            rootMessage={threadNav.rootMessage}
                            seedMessages={threadNav.seedMessages}
                            darkMode={resolvedThemeMode === 'dark'}
                            onBack={closeMessageThread}
                          />
                        );
                      })()
                    ) : null}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'privateCircleHub'} elevated>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const PrivateCircleHubScreen = require('./screens/community/PrivateCircleHubScreen').default;
                      return (
                        <PrivateCircleHubScreen
                          privateCircleId={privateCircleHubId || ''}
                          userId={session?.userId ?? null}
                          darkMode={resolvedThemeMode === 'dark'}
                          onToggleTheme={toggleTheme}
                          onBack={() => {
                            setActiveTab('chats');
                            if (Platform.OS === 'web') pushWebPath(shellPathForTab('chats'));
                            setPhase('home');
                          }}
                          onOpenVoiceRoom={() => {}}
                          onOpenUserProfile={(uid) => {
                            profileExitRef.current = { type: 'home' };
                            if (Platform.OS === 'web') pushWebPath(profilePathForUserId(uid));
                            setProfileUserId(uid);
                            setPhase('profile');
                          }}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'profile'} elevated>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const UserProfileScreen = require('./screens/UserProfileScreen').default;
                      return (
                        <UserProfileScreen
                          targetUserId={profileUserId}
                          darkMode={resolvedThemeMode === 'dark'}
                          onToggleTheme={toggleTheme}
                          onBack={() => {
                            const exit = profileExitRef.current;
                            if (Platform.OS === 'web') {
                              if (exit.type === 'chat') window.history.back();
                              else { pushShellTabPathFromStore(); setPhase('home'); }
                            } else {
                              setPhase(exit.type === 'chat' ? 'chat' : 'home');
                            }
                            setProfileUserId(null);
                          }}
                          onCreateNote={() => {
                            const uid = session?.userId;
                            if (!uid) return;
                            noteComposerExitRef.current = { type: 'profile', profileUserId: profileUserId };
                            setNoteComposerTargetId(uid);
                            setPhase('noteComposer');
                          }}
                          onOpenFriendsNotesFeed={() => {
                            friendsNotesExitRef.current = { type: 'profile', profileUserId: profileUserId };
                            setPhase('friendsNotes');
                          }}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'noteComposer'}>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const NoteComposerScreen = require('./screens/NoteComposerScreen').default;
                      return noteComposerTargetId ? (
                        <NoteComposerScreen
                          sessionUserId={session?.userId || ''}
                          targetUserId={noteComposerTargetId}
                          darkMode={resolvedThemeMode === 'dark'}
                          onBack={() => {
                            const exit = noteComposerExitRef.current;
                            setNoteComposerTargetId(null);
                            if (Platform.OS === 'web') {
                              if (exit.type === 'profile' && exit.profileUserId) {
                                window.history.pushState({}, '', profilePathForUserId(exit.profileUserId));
                                setProfileUserId(exit.profileUserId);
                                setPhase('profile');
                                return;
                              }
                              pushShellTabPathFromStore();
                              setPhase('home');
                            } else {
                              if (exit.type === 'profile' && exit.profileUserId) {
                                setProfileUserId(exit.profileUserId);
                                setPhase('profile');
                              } else {
                                setPhase('home');
                              }
                            }
                          }}
                        />
                      ) : null;
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'miniCircle'} elevated>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {miniCircleKind ? (() => {
                      const MiniCircleRouterScreen = require('./screens/mart/MiniCircleRouterScreen').default;
                      return (
                        <MiniCircleRouterScreen
                          kind={miniCircleKind}
                          onBack={() => {
                            setMiniCircleKind(null);
                            setActiveTab('mart');
                            setPhase('home');
                          }}
                          onOpenChatAtMessage={openChatAtMessage}
                          onOpenMessageThread={openMessageThreadFromChat}
                          onOpenPrivateCircle={(pcId) => {
                            setPrivateCircleHubId(pcId);
                            if (Platform.OS === 'web') pushWebPath(privateCircleHubPath(pcId));
                            setPhase('privateCircleHub');
                          }}
                          onOpenAiSupport={openAiSupportFullScreen}
                          onOpenAiAssistantChat={openAiAssistantChat}
                          onOpenExploreCircle={(slug) => {
                            setMiniCircleKind(null);
                            focusExploreCircle(slug);
                            setPhase('home');
                          }}
                          onOpenChat={(id) => {
                            setMiniCircleKind(null);
                            const route = parseOpenCircleId(id);
                            if (!route) return;
                            setChatRoute(route);
                            setPhase('chat');
                          }}
                        />
                      );
                    })() : null}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'friendsNotes'}>
                  <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const FriendsNotesFeedScreen = require('./screens/FriendsNotesFeedScreen').default;
                      return (
                        <FriendsNotesFeedScreen
                          sessionUserId={session?.userId || ''}
                          darkMode={resolvedThemeMode === 'dark'}
                          onBack={() => {
                            const exit = friendsNotesExitRef.current;
                            if (Platform.OS === 'web') {
                              if (exit.type === 'profile' && exit.profileUserId) {
                                window.history.pushState({}, '', profilePathForUserId(exit.profileUserId));
                                setProfileUserId(exit.profileUserId);
                                setPhase('profile');
                                return;
                              }
                              pushShellTabPathFromStore();
                              setPhase('home');
                            } else if (exit.type === 'profile' && exit.profileUserId) {
                              setProfileUserId(exit.profileUserId);
                              setPhase('profile');
                            } else {
                              setPhase('home');
                            }
                          }}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <DmP2pCallShellGate />
                <MobileDevTools />
                <ShellThemeProvider mode={resolvedThemeMode} preference={themeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                  <ToastContainer />
                  <CircleAlertHost />
                </ShellThemeProvider>
                <UpdateManager />
                <WebPushOnboarding
                  accessToken={session?.accessToken ?? null}
                  onDismiss={() => {}}
                />
                {Platform.OS === 'web' && webLaunchSplash ? (
                  <SplashSystem state={webBoot.splashState} colorMode={resolvedThemeMode} visible />
                ) : null}
                {launchOverlayVisible && Platform.OS !== 'web' ? (
                  <AppBootOverlay />
                ) : null}
              </View>
              <CircleLiveRoomOverlay />
              {isAuthenticated ? <QrLoginDeepLinkListener userId={session?.userId} /> : null}
              {isAuthenticated ? (
                <CircleDeepLinkListener
                  onOpenChat={(route) => {
                    setChatRoute(route);
                    setActiveTab('chats');
                    setPhase('chat');
                  }}
                  onOpenPrivateCircleHub={(id) => {
                    setPrivateCircleHubId(id);
                    setPhase('privateCircleHub');
                  }}
                  onOpenShellTab={(tab) => {
                    if (tab) setActiveTab(tab);
                    setPhase('home');
                  }}
                  onQrChallenge={() => {
                    /* QrLoginDeepLinkListener handles QR approve UI */
                  }}
                />
              ) : null}
              </CircleLiveRoomProvider>
              </SecureChatProvider>
            </BottomSheetModalProviderGate>
          </AppUiLocaleProvider>
        </GestureHandlerRootView>
        {Platform.OS === 'web' ? <MobileWebInstallGate /> : null}
        </PremiumExperienceProvider>
      </SafeAreaProvider>
      </StudioPickBridge>
      </StudioPreviewBridge>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: {
    flex: 1,
    backgroundColor: '#ffffff',
    ...(Platform.OS === 'web'
      ? {
          minHeight: '100vh',
          height: '100%',
          width: '100%',
        }
      : {}),
  },
  errorBox: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: '#fef2f2',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#991b1b',
    marginBottom: 8,
  },
  errorBody: {
    fontSize: 14,
    color: '#7f1d1d',
    marginBottom: 12,
  },
  errorHint: {
    fontSize: 13,
    color: '#64748b',
  },
});
