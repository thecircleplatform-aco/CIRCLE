import 'react-native-gesture-handler';
import 'react-native-reanimated';
import './setup-reanimated-web.js';
import { useAppInitialization, AppPhase } from './hooks/useAppInitialization';
import { PhaseWrapper } from './components/PhaseWrapper';
import { ToastContainer } from './components/ToastContainer';
import { BottomSheetModalProviderGate } from './components/BottomSheetModalProviderGate';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Alert, AppState, Platform, StyleSheet, Text, View, useColorScheme } from 'react-native';
import {
  ensureExpoAvEnabled,
  prepareExpoAvForBackground,
  releaseAllExpoSounds,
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
  isAdminWebPath,
  parseProfileShareRoute,
  parseProfileUserRoute,
  parseReportUserRoute,
  parseShellTabFromAnyPath,
  profilePathForUserId,
  profileSharePathForUserId,
  readInitialChatRoute,
  reportPathForUserId,
  shellPathForTab,
  AI_SUPPORT_PATH,
  AI_SUPPORT_SESSION_ID,
  isAiSupportShellPath,
} from './lib/chatRoute';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getAuthSnapshot, setAuthSession, useAuthStore } from './hooks/useAuthStore';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { clearRegisteredPushFromServer, startCirclePushListeners } from './lib/circlePush';
import { DmP2pCallShellGate } from './calls/DmP2pCallShellGate';
import { clearAuthBundle, ensureSession, getMemoryAccessToken, loadStoredAuth, setMemoryAccessToken, subscribeAuthInvalid } from './lib/circleSession';
import { setChatOpenFromPushListener } from './lib/pushNavigationBus';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { getNavigationState, goToRoomsAndRequestDmDirectVoice, setActiveTab } from './hooks/useNavigationStore';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import AuthGate from './components/AuthGate';
import AppBootOverlay from './components/AppBootOverlay';
import CircleBootSplash from './components/CircleBootSplash';
import SplashSystem from './components/web/splash/SplashSystem';
import UpdateManager from './components/web/UpdateManager';
import WebPushOnboarding from './components/web/WebPushOnboarding';
import { useWebBootExperience } from './hooks/useWebBootExperience';
import { devFastWebBoot, fastNativeBoot } from './lib/devFastBoot';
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

if (typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS !== 'web') {
  try {
    require('react-devtools-core').connectToDevTools({ host: 'localhost', port: 8097 });
  } catch {
    /* optional — use adb reverse tcp:8097 with desktop React DevTools */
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
  if (isAdminWebPath(pathname)) return 'auth';
  return 'auth';
}

const ADMIN_TABS = new Set(['dashboard', 'reports', 'users', 'content', 'circles', 'web', 'audit']);
/** /admin/web/{id} — download editor slugs (release + per-platform) and CMS pages */
const ADMIN_WEB_STATIC = new Set(['release', 'web', 'ios', 'android', 'windows', 'macos', 'apk', 'pricing', 'faq', 'team', 'agents']);
const ADMIN_USERS_STATIC = new Set([
  'dashboard',
  'create',
  'directory',
  'banned',
  'paid',
  'free',
  'flagged',
  'help',
]);

function parseAdminRoute(pathname) {
  const base = {
    tab: 'dashboard',
    circleId: null,
    usersSection: 'dashboard',
    userId: null,
    webSection: 'release',
    webPostSlug: null,
  };
  if (typeof pathname !== 'string') return base;
  const p = pathname.replace(/\/+$/, '').toLowerCase();
  if (p === '/admin') return base;
  if (!p.startsWith('/admin/')) return base;
  const segs = p.slice('/admin/'.length).split('/').filter(Boolean);
  const tab = ADMIN_TABS.has(segs[0]) ? segs[0] : 'dashboard';
  const circleId = tab === 'circles' && segs[1] ? decodeURIComponent(segs[1]) : null;
  let usersSection = 'dashboard';
  let userId = null;
  if (tab === 'users') {
    const s = segs[1] || 'dashboard';
    if (ADMIN_USERS_STATIC.has(s)) {
      usersSection = s;
      userId = null;
    } else {
      usersSection = 'user';
      userId = decodeURIComponent(segs[1]);
    }
  }
  let webSection = 'release';
  let webPostSlug = null;
  if (tab === 'web') {
    const w1 = segs[1];
    if (!w1) {
      webSection = 'release';
    } else if (w1 === 'posts') {
      const w2 = segs[2];
      if (w2 === 'new') {
        webSection = 'postNew';
      } else if (w2) {
        webSection = 'postEdit';
        webPostSlug = decodeURIComponent(w2);
      } else {
        webSection = 'posts';
      }
    } else if (ADMIN_WEB_STATIC.has(w1)) {
      webSection = w1;
    } else {
      webSection = 'release';
    }
  }
  return { tab, circleId, usersSection, userId, webSection, webPostSlug };
}

function adminPathForTab(tab, circleId = null, usersSection = 'dashboard', userId = null, webSection = 'release', webPostSlug = null) {
  const safe = ADMIN_TABS.has(String(tab || '').toLowerCase()) ? String(tab).toLowerCase() : 'dashboard';
  if (safe === 'circles' && circleId) return `/admin/circles/${encodeURIComponent(String(circleId))}`;
  if (safe === 'users') {
    if (usersSection === 'user' && userId) return `/admin/users/${encodeURIComponent(String(userId))}`;
    if (usersSection === 'create') return '/admin/users/create';
    if (usersSection === 'directory') return '/admin/users/directory';
    if (usersSection === 'banned') return '/admin/users/banned';
    if (usersSection === 'paid') return '/admin/users/paid';
    if (usersSection === 'free') return '/admin/users/free';
    if (usersSection === 'flagged') return '/admin/users/flagged';
    if (usersSection === 'help') return '/admin/users/help';
    return '/admin/users/dashboard';
  }
  if (safe === 'web') {
    const ws = String(webSection || 'release').toLowerCase();
    if (ws === 'postnew') return '/admin/web/posts/new';
    if (ws === 'postedit' && webPostSlug) return `/admin/web/posts/${encodeURIComponent(String(webPostSlug))}`;
    if (ws === 'posts') return '/admin/web/posts';
    if (ADMIN_WEB_STATIC.has(ws)) return `/admin/web/${ws}`;
    return '/admin/web/release';
  }
  return `/admin/${safe}`;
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
  const webBoot = useWebBootExperience({
    isReady,
    isAuthenticated,
    initSplashState: bootSplashState,
  });

  const [authGateKey, setAuthGateKey] = useState(0);
  const [launchOverlayVisible, setLaunchOverlayVisible] = useState(false);
  const [adminRoute, setAdminRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return { tab: 'dashboard', circleId: null, usersSection: 'dashboard', userId: null, webSection: 'release', webPostSlug: null };
    return parseAdminRoute(window.location.pathname);
  });
  const [chatRoute, setChatRoute] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const thread = parseMessageThreadRoute(window.location.pathname);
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
  const reportExitRef = useRef({ type: 'home', profileUserId: null });
  const editContactExitRef = useRef({ type: 'home', profileUserId: null });
  const noteComposerExitRef = useRef({ type: 'profile', profileUserId: null });
  const friendsNotesExitRef = useRef({ type: 'profile', profileUserId: null });
  const [hasExplicitChatRoute, setHasExplicitChatRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return (
      parseChatRoute(window.location.pathname) != null ||
      parseMessageThreadRoute(window.location.pathname) != null
    );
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

  const systemColorScheme = useColorScheme();
  const [webLaunchSplash, setWebLaunchSplash] = useState(Platform.OS === 'web' && !devFastWebBoot);

  useEffect(() => {
    if (devFastWebBoot && Platform.OS === 'web') {
      dismissWebStaticBootSplash();
    }
  }, []);

  useEffect(() => {
    if (isReady && Platform.OS !== 'web' && !fastNativeBoot) {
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
    if (Platform.OS === 'web' || !launchOverlayVisible) return;
    const t = setTimeout(() => setLaunchOverlayVisible(false), 520);
    return () => clearTimeout(t);
  }, [launchOverlayVisible]);

  const handleSignOutFromChat = useCallback(async () => {
    const bearer = getMemoryAccessToken();
    const signedOutUserId = getAuthSnapshot()?.session?.userId ?? null;
    try { await clearRegisteredPushFromServer(bearer); } catch (e) { console.warn('[app] push unregister', e); }
    if (Platform.OS === 'web') {
      try { await unregisterWebPushSubscription(bearer); } catch (e) { console.warn('[app] web push unregister', e); }
    }
    setMemoryAccessToken(null);
    setAuthSession(null);
    try {
      const { removeSavedAccount } = await import('./lib/circleMultiAccount');
      await removeSavedAccount(signedOutUserId);
      await clearAuthBundle();
    } catch (e) {
      console.warn('[app] sign out', e);
    }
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
    if (Platform.OS === 'web' && typeof window !== 'undefined') pushWebPath(AI_SUPPORT_PATH);
    setPhase('aiSupport');
  }, [setPhase]);

  const openMessageThreadFromChat = useCallback(
    (payload) => {
      const route = { mode: chatRoute.mode, targetId: chatRoute.targetId };
      setThreadNav({
        chatRoute: route,
        messageId: payload.messageId,
        rootMessage: payload.rootMessage ?? null,
        chatId: payload.chatId ?? null,
        seedMessages: payload.seedMessages ?? [],
      });
      setChatRoute(route);
      if (Platform.OS === 'web') {
        pushWebPath(messageThreadPath(route, payload.messageId));
      }
      setPhase('chatThread');
    },
    [chatRoute.mode, chatRoute.targetId, setPhase]
  );

  const closeMessageThread = useCallback(() => {
    setThreadNav(null);
    if (Platform.OS === 'web') {
      pushWebPath(chatPathForRoute(chatRoute));
    }
    setPhase('chat');
  }, [chatRoute, setPhase]);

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

  const onWebAuthenticated = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const pathname = window.location.pathname;
      if (isAdminWebPath(pathname)) { setAdminRoute(parseAdminRoute(pathname)); setPhase('admin'); return; }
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
      if (isAiSupportShellPath(pathname)) { setPhase('aiSupport'); return; }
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

  /** Old bookmarks at `/` → explicit tab path so the shell always has a named route. */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    if (phase !== 'home') return undefined;
    const p = window.location.pathname.replace(/\/$/, '') || '/';
    if (p !== '/') return undefined;
    replaceShellTabPathFromStore();
  }, [phase]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isReady || !isAuthenticated || typeof window === 'undefined') return undefined;
    const pathname = window.location.pathname;
    if (isAdminWebPath(pathname)) {
      setAdminRoute(parseAdminRoute(pathname));
      setPhase('admin');
    }
  }, [isReady, isAuthenticated, setPhase]);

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
        setAdminRoute(parseAdminRoute(pathname));
        setPhase('admin');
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
        setPhase('aiSupport');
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
        if (next) return 'chat';
        if (isAdminWebPath(pathname)) return 'admin';
        if (curr === 'admin') return 'admin';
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
        void prepareExpoAvForBackground();
      }
    });
    return () => sub.remove();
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
            showProgress
          />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <RootErrorBoundary>
      <SafeAreaProvider>
        <PremiumExperienceProvider>
        <GestureHandlerRootView
          style={[
            styles.root,
            Platform.OS === 'web' && {
              backgroundColor: resolvedThemeMode === 'dark' ? '#020617' : '#ffffff',
            },
          ]}
        >
          <AppUiLocaleProvider>
            <BottomSheetModalProviderGate>
              <SecureChatProvider enabled={phase !== 'auth'}>
              <View style={styles.flex}>
                <PhaseWrapper visible={phase === 'auth'}>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    <AuthGate key={authGateKey} onAuthenticated={onWebAuthenticated} />
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'admin'} elevated>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const AdminWebDashboardScreen = require('./screens/admin/AdminWebDashboardScreen').default;
                      return (
                        <AdminWebDashboardScreen
                          darkMode={resolvedThemeMode === 'dark'}
                          routeTab={adminRoute.tab}
                          routeCircleId={adminRoute.circleId}
                          routeUsersSection={adminRoute.usersSection}
                          routeUserId={adminRoute.userId}
                          routeWebSection={adminRoute.webSection}
                          routeWebPostSlug={adminRoute.webPostSlug}
                          onExit={() => {
                            if (Platform.OS === 'web' && typeof window !== 'undefined') {
                              pushWebPath(shellPathForTab('chats'));
                            }
                            setPhase('home');
                          }}
                          onRouteTabChange={(tab, circleId, usersSection, userId, webSection, webPostSlug) => {
                            const path = adminPathForTab(
                              tab,
                              circleId,
                              usersSection,
                              userId,
                              webSection,
                              webPostSlug
                            );
                            setAdminRoute(parseAdminRoute(path));
                            if (Platform.OS === 'web') pushWebPath(path);
                          }}
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'home'}>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const AppShell = require('./components/AppShell').default;
                      return (
                        <AppShell
                          onOpenCircle={(id) => {
                            if (id.startsWith('private-circle:')) {
                              const pcId = id.slice('private-circle:'.length);
                              setPrivateCircleHubId(pcId);
                              if (Platform.OS === 'web') pushWebPath(privateCircleHubPath(pcId));
                              setPhase('privateCircleHub');
                              return;
                            }
                            const route = id.startsWith('dm:')
                              ? { mode: 'dm', targetId: id.slice(3) }
                              : id.startsWith('group:')
                                ? { mode: 'group', targetId: id.slice(6) }
                                : { mode: 'circle', targetId: id };
                            setChatRoute(route);
                            if (Platform.OS === 'web') pushWebPath(chatPathForRoute(route));
                            setPhase('chat');
                          }}
                          onOpenUserProfile={(uid) => { profileExitRef.current = { type: 'home' }; if (Platform.OS === 'web') pushWebPath(profilePathForUserId(uid)); setProfileUserId(uid); setPhase('profile'); }}
                          onOpenReportUser={(uid) => { reportExitRef.current = { type: 'home' }; pushWebPath(reportPathForUserId(uid)); setReportTargetUserId(uid); setPhase('report'); }}
                          onSignOut={handleSignOutFromChat}
                          onBeginNewAccount={handleBeginNewAccount}
                          onOpenAiSupportFullScreen={openAiSupportFullScreen}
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
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const ChatScreen = require('./screens/ChatScreen').default;
                      return (
                        <ChatScreen
                          mode={chatRoute.mode}
                          targetId={chatRoute.targetId}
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
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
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
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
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
                          onOpenVoiceRoom={() => {
                            setActiveTab('rooms');
                            if (Platform.OS === 'web') pushWebPath('/rooms/voice');
                            setPhase('home');
                          }}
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
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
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
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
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

                <PhaseWrapper visible={phase === 'friendsNotes'}>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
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
                <ToastContainer />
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
              </SecureChatProvider>
            </BottomSheetModalProviderGate>
          </AppUiLocaleProvider>
        </GestureHandlerRootView>
        </PremiumExperienceProvider>
      </SafeAreaProvider>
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
