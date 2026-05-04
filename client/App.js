import 'react-native-gesture-handler';
import '@expo/metro-runtime';
import { BottomSheetModalProviderGate } from './components/BottomSheetModalProviderGate';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Alert, Platform, StyleSheet, Text, View, useColorScheme } from 'react-native';
import {
  chatPathForRoute,
  circleHubPath,
  parseCircleHubRoute,
  parseChatRoute,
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
import { setAuthSession, useAuthStore } from './hooks/useAuthStore';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { clearRegisteredPushFromServer, startCirclePushListeners } from './lib/circlePush';
import { DmP2pCallShell } from './calls/DmP2pCallShell';
import { clearAuthBundle, ensureSession, getMemoryAccessToken, loadStoredAuth, setMemoryAccessToken, subscribeAuthInvalid } from './lib/circleSession';
import { setChatOpenFromPushListener } from './lib/pushNavigationBus';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { getNavigationState, goToRoomsAndRequestDmDirectVoice, setActiveTab } from './hooks/useNavigationStore';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import AuthGate from './components/AuthGate';
import AppBootOverlay from './components/AppBootOverlay';
import { configureRevenueCat } from './lib/revenueCat';
import { applyScrollOptimizations } from './lib/applyScrollOptimizations';
import { applyWebSmoothScroll } from './lib/webSmoothScroll';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 450 });
applyScrollOptimizations();
applyWebSmoothScroll();

/** PWA: remove HTML splash from `pwa-postbuild.js` after React commits (bundle load no longer shows a blank `#root`). */
function dismissWebStaticBootSplash() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const el = document.getElementById('circle-web-boot-splash');
  if (!el) return;
  el.style.pointerEvents = 'none';
  el.style.opacity = '0';
  window.setTimeout(() => {
    try {
      el.remove();
    } catch (_) {
      /* ignore */
    }
  }, 300);
}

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
          <Text style={styles.errorHint}>Open the browser devtools console for the full stack.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [launchOverlayVisible, setLaunchOverlayVisible] = useState(false);
  const [phase, setPhase] = useState(() => webAuthPhaseForPath());
  const [adminRoute, setAdminRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return { tab: 'dashboard', circleId: null, usersSection: 'dashboard', userId: null, webSection: 'release', webPostSlug: null };
    }
    return parseAdminRoute(window.location.pathname);
  });
  const [themeMode, setThemeMode] = useState('system');
  const systemColorScheme = useColorScheme();
  const [chatRoute, setChatRoute] = useState(() => readInitialChatRoute());
  const [profileShareUserId, setProfileShareUserId] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    return parseProfileShareRoute(window.location.pathname);
  });
  const [profileUserId, setProfileUserId] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
    const share = parseProfileShareRoute(window.location.pathname);
    if (share) return share;
    return parseProfileUserRoute(window.location.pathname);
  });
  /** Where the in-app Back button returns when leaving profile (native always; web when not using history.back). */
  const profileExitRef = useRef({ type: 'home' });
  const [reportTargetUserId, setReportTargetUserId] = useState(null);
  const [circlePageSlug, setCirclePageSlug] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return parseCircleHubRoute(window.location.pathname);
    }
    return null;
  });
  const [reportMessageMeta, setReportMessageMeta] = useState(null);
  const [editContactUserId, setEditContactUserId] = useState(null);
  const { session } = useAuthStore();
  /** `{ type: 'profile', profileUserId }` when report was opened from a profile; else `{ type: 'home' }`. */
  const reportExitRef = useRef({ type: 'home', profileUserId: null });
  /** PWA / browser: show at most one "reload for update" prompt per full page lifetime. */
  const pwaSwUpdatePromptedRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await configureRevenueCat(session?.userId || null);
      } catch (e) {
        if (!cancelled) {
          console.warn('[revenuecat] configure failed', e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session?.userId]);

  const editContactExitRef = useRef({ type: 'home', profileUserId: null });
  const [hasExplicitChatRoute, setHasExplicitChatRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return parseChatRoute(window.location.pathname) != null;
  });

  const handleSignOutFromChat = useCallback(async () => {
    const bearer = getMemoryAccessToken();
    try {
      await clearRegisteredPushFromServer(bearer);
    } catch (e) {
      console.warn('[app] push unregister', e);
    }
    try {
      await clearAuthBundle();
    } catch (e) {
      console.warn('[app] sign out', e);
    }
    setMemoryAccessToken(null);
    setAuthSession(null);
    pushWebPath('/login');
    setPhase('auth');
  }, []);

  const openAiSupportFullScreen = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      pushWebPath(AI_SUPPORT_PATH);
    }
    setPhase('aiSupport');
  }, []);

  /** Token rotation / secret change: refresh token no longer valid → redirect to sign-in (auto). */
  useEffect(() => {
    return subscribeAuthInvalid(() => {
      setMemoryAccessToken(null);
      setAuthSession(null);
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        if (window.location.pathname !== '/login') {
          window.history.pushState({}, '', '/login');
        }
      }
      setPhase('auth');
    });
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const t = await loadThemePref();
      if (alive) setThemeMode(t);
    })();
    return () => {
      alive = false;
    };
  }, []);

  /** Expo web on 127.0.0.1 hits stricter CORS than localhost on many APIs — normalize to localhost. */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (window.location.hostname !== '127.0.0.1') return;
    const { protocol, port, pathname, search, hash } = window.location;
    const portPart = port ? `:${port}` : '';
    const next = `${protocol}//localhost${portPart}${pathname}${search}${hash}`;
    if (window.location.href !== next) window.location.replace(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const base = prev === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : prev;
      const next = base === 'dark' ? 'light' : 'dark';
      void saveThemePref(next);
      return next;
    });
  }, [systemColorScheme]);

  const setShellMode = useCallback((next) => {
    const m = next === 'system' ? 'system' : next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
  }, []);

  const resolvedThemeMode = themeMode === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : themeMode;

  const onWebAuthenticated = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const pathname = window.location.pathname;
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        setAdminRoute(parseAdminRoute(pathname));
        setPhase('admin');
        return;
      }
      const shareId = parseProfileShareRoute(pathname);
      if (shareId) {
        profileExitRef.current = { type: 'home' };
        setProfileShareUserId(shareId);
        setProfileUserId(shareId);
        setPhase('profileShare');
        return;
      }
      const reportId = parseReportUserRoute(pathname);
      if (reportId) {
        reportExitRef.current = { type: 'home', profileUserId: null };
        setReportTargetUserId(reportId);
        setReportMessageMeta(null);
        setPhase('report');
        return;
      }
      const profileId = parseProfileUserRoute(pathname);
      if (profileId) {
        profileExitRef.current = { type: 'home' };
        setProfileShareUserId(null);
        setProfileUserId(profileId);
        setPhase('profile');
        return;
      }
      const circleHubSlugAuth = parseCircleHubRoute(pathname);
      if (circleHubSlugAuth) {
        setCirclePageSlug(circleHubSlugAuth);
        setPhase('circlePage');
        return;
      }
      if (isAiSupportShellPath(pathname)) {
        setPhase('aiSupport');
        return;
      }
      const shellTabAuth = parseShellTabFromAnyPath(pathname);
      if (shellTabAuth) setActiveTab(shellTabAuth);
    }
    setPhase('home');
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const a = await loadStoredAuth();
        if (!alive) return;
        if (a.accessToken && a.userId && a.chatId) {
          setMemoryAccessToken(a.accessToken);
          setAuthSession({
            userId: a.userId,
            displayName: a.displayName || 'Circle user',
            chatId: a.chatId,
            circleId: a.circleId,
            email: a.email,
            isVerified: a.isVerified,
            accessToken: a.accessToken,
            requiresCompletion: a.requiresCompletion,
            needsOnboarding: a.needsOnboarding,
            avatarUrl: resolveAbsoluteCircleMediaUrl(a.avatarUrl),
            gender: a.gender,
            country: a.country,
          });
          const pathnameBoot =
            Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : '';
          if (pathnameBoot === '/admin' || pathnameBoot.startsWith('/admin/')) {
            setAdminRoute(parseAdminRoute(pathnameBoot));
            setPhase('admin');
            return;
          }
          const shareIdBoot = pathnameBoot ? parseProfileShareRoute(pathnameBoot) : null;
          if (shareIdBoot) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(shareIdBoot);
            setProfileUserId(shareIdBoot);
            setPhase('profileShare');
            return;
          }
          const reportIdBoot =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseReportUserRoute(window.location.pathname)
              : null;
          if (reportIdBoot) {
            reportExitRef.current = { type: 'home', profileUserId: null };
            setReportTargetUserId(reportIdBoot);
            setReportMessageMeta(null);
            setPhase('report');
            return;
          }
          const profileId =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseProfileUserRoute(window.location.pathname)
              : null;
          if (profileId) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(null);
            setProfileUserId(profileId);
            setPhase('profile');
            return;
          }
          const circleHubBoot = pathnameBoot ? parseCircleHubRoute(pathnameBoot) : null;
          if (circleHubBoot) {
            setCirclePageSlug(circleHubBoot);
            setPhase('circlePage');
            return;
          }
          if (pathnameBoot && isAiSupportShellPath(pathnameBoot)) {
            setPhase('aiSupport');
            return;
          }
          if (syncShellTabFromLocationUrl()) {
            setPhase('home');
            return;
          }
          setPhase(hasExplicitChatRoute ? 'chat' : 'home');
          return;
        }
        // Login may finish while this async read is in flight; don't replace home/chat with / public.
        if (getMemoryAccessToken()) {
          const pathnameBoot2 =
            Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : '';
          if (pathnameBoot2 === '/admin' || pathnameBoot2.startsWith('/admin/')) {
            setAdminRoute(parseAdminRoute(pathnameBoot2));
            setPhase('admin');
            return;
          }
          const shareIdBoot2 = pathnameBoot2 ? parseProfileShareRoute(pathnameBoot2) : null;
          if (shareIdBoot2) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(shareIdBoot2);
            setProfileUserId(shareIdBoot2);
            setPhase('profileShare');
            return;
          }
          const reportIdBoot2 =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseReportUserRoute(window.location.pathname)
              : null;
          if (reportIdBoot2) {
            reportExitRef.current = { type: 'home', profileUserId: null };
            setReportTargetUserId(reportIdBoot2);
            setReportMessageMeta(null);
            setPhase('report');
            return;
          }
          const profileIdBoot =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseProfileUserRoute(window.location.pathname)
              : null;
          if (profileIdBoot) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(null);
            setProfileUserId(profileIdBoot);
            setPhase('profile');
            return;
          }
          const circleHubBoot2 = pathnameBoot2 ? parseCircleHubRoute(pathnameBoot2) : null;
          if (circleHubBoot2) {
            setCirclePageSlug(circleHubBoot2);
            setPhase('circlePage');
            return;
          }
          if (pathnameBoot2 && isAiSupportShellPath(pathnameBoot2)) {
            setPhase('aiSupport');
            return;
          }
          if (syncShellTabFromLocationUrl()) {
            setPhase('home');
            return;
          }
          setPhase(hasExplicitChatRoute ? 'chat' : 'home');
          return;
        }
        setPhase(webAuthPhaseForPath());
      } catch (e) {
        console.warn('[app] boot', e);
        if (!alive) return;
        if (getMemoryAccessToken()) {
          const pathnameErr =
            Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.pathname : '';
          if (pathnameErr === '/admin' || pathnameErr.startsWith('/admin/')) {
            setAdminRoute(parseAdminRoute(pathnameErr));
            setPhase('admin');
            return;
          }
          const shareIdErr = pathnameErr ? parseProfileShareRoute(pathnameErr) : null;
          if (shareIdErr) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(shareIdErr);
            setProfileUserId(shareIdErr);
            setPhase('profileShare');
            return;
          }
          const reportIdErr =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseReportUserRoute(window.location.pathname)
              : null;
          if (reportIdErr) {
            reportExitRef.current = { type: 'home', profileUserId: null };
            setReportTargetUserId(reportIdErr);
            setReportMessageMeta(null);
            setPhase('report');
            return;
          }
          const profileIdErr =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? parseProfileUserRoute(window.location.pathname)
              : null;
          if (profileIdErr) {
            profileExitRef.current = { type: 'home' };
            setProfileShareUserId(null);
            setProfileUserId(profileIdErr);
            setPhase('profile');
            return;
          }
          const circleHubErr = pathnameErr ? parseCircleHubRoute(pathnameErr) : null;
          if (circleHubErr) {
            setCirclePageSlug(circleHubErr);
            setPhase('circlePage');
            return;
          }
          if (pathnameErr && isAiSupportShellPath(pathnameErr)) {
            setPhase('aiSupport');
            return;
          }
          if (syncShellTabFromLocationUrl()) {
            setPhase('home');
            return;
          }
          setPhase(hasExplicitChatRoute ? 'chat' : 'home');
          return;
        }
        setPhase(webAuthPhaseForPath());
      } finally {
        if (alive && Platform.OS !== 'web') {
          setLaunchOverlayVisible(true);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [hasExplicitChatRoute]);

  useLayoutEffect(() => {
    if (Platform.OS === 'web' || !launchOverlayVisible) return;
    void SplashScreen.hideAsync().catch(() => {});
  }, [launchOverlayVisible]);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const id = requestAnimationFrame(() => dismissWebStaticBootSplash());
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !launchOverlayVisible) return;
    const t = setTimeout(() => setLaunchOverlayVisible(false), 640);
    return () => clearTimeout(t);
  }, [launchOverlayVisible]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    setChatOpenFromPushListener((route) => {
      setChatRoute(route);
      setActiveTab('chats');
      setPhase('chat');
    });
    const stop = startCirclePushListeners();
    return () => {
      stop();
      setChatOpenFromPushListener(null);
    };
  }, []);

  /** Old bookmarks at `/` → explicit tab path so the shell always has a named route. */
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    if (phase !== 'home') return undefined;
    const p = window.location.pathname.replace(/\/$/, '') || '/';
    if (p !== '/') return undefined;
    replaceShellTabPathFromStore();
  }, [phase]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const pathname = window.location.pathname;
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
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
      const next = parseChatRoute(pathname);
      setHasExplicitChatRoute(next != null);
      setChatRoute(next || { mode: 'circle', targetId: 'main' });
      setPhase((curr) => {
        if (next) return 'chat';
        if (curr === 'chat' || curr === 'home') return 'home';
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
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    if (!('serviceWorker' in navigator)) return undefined;

    let cancelled = false;
    let focusHandler;

    const promptReloadForNewWorker = () => {
      if (cancelled || pwaSwUpdatePromptedRef.current) return;
      if (!navigator.serviceWorker.controller) return;
      pwaSwUpdatePromptedRef.current = true;
      Alert.alert(
        'Update available',
        'A new version of Circle is ready. Reload to use it (including when installed as an app).',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Reload', onPress: () => window.location.reload() },
        ]
      );
    };

    const attachUpdateListeners = (registration) => {
      if (cancelled) return;
      if (registration.waiting) {
        promptReloadForNewWorker();
      }
      registration.addEventListener('updatefound', () => {
        const nw = registration.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            promptReloadForNewWorker();
          }
        });
      });
      focusHandler = () => {
        void registration.update();
      };
      window.addEventListener('focus', focusHandler);
    };

    const register = () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          attachUpdateListeners(registration);
        })
        .catch((err) => {
          console.warn('[pwa] service worker registration failed', err);
        });
    };

    if (typeof document !== 'undefined' && document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register);
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', register);
      if (focusHandler) {
        window.removeEventListener('focus', focusHandler);
      }
    };
  }, []);

  let inner;
  if (phase === 'auth') {
    inner = (
      <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
        <AuthGate onAuthenticated={onWebAuthenticated} />
      </ShellThemeProvider>
    );
  } else if (phase === 'home') {
    const AppShell = require('./components/AppShell').default;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <AppShell
          onOpenCircle={(targetId) => {
            const nextRoute =
              typeof targetId === 'string' && targetId.startsWith('dm:')
                ? { mode: 'dm', targetId: targetId.slice(3) }
                : typeof targetId === 'string' && targetId.startsWith('group:')
                  ? { mode: 'group', targetId: targetId.slice(6) }
                  : { mode: 'circle', targetId };
            setChatRoute(nextRoute);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', chatPathForRoute(nextRoute));
              setHasExplicitChatRoute(true);
            }
            setPhase('chat');
          }}
          onOpenUserProfile={(uid) => {
            profileExitRef.current = { type: 'home' };
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushWebPath(profilePathForUserId(uid));
            }
            setProfileShareUserId(null);
            setProfileUserId(uid);
            setPhase('profile');
          }}
          onOpenReportUser={(uid) => {
            reportExitRef.current = { type: 'home', profileUserId: null };
            pushWebPath(reportPathForUserId(uid));
            setReportTargetUserId(uid);
            setReportMessageMeta(null);
            setPhase('report');
          }}
          onSignOut={handleSignOutFromChat}
          onOpenAiSupportFullScreen={openAiSupportFullScreen}
        />
      </ShellThemeProvider>
    );
  } else if (phase === 'aiSupport') {
    const AiSupportChatScreen = require('./screens/AiSupportChatScreen').default;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <AiSupportChatScreen
          sessionId={AI_SUPPORT_SESSION_ID}
          onBack={() => {
            setActiveTab('you');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushWebPath('/you');
            }
            setPhase('home');
          }}
        />
      </ShellThemeProvider>
    );
  } else if (phase === 'profile') {
    const UserProfileScreen = require('./screens/UserProfileScreen').default;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <UserProfileScreen
          targetUserId={profileUserId}
          darkMode={resolvedThemeMode === 'dark'}
          onToggleTheme={toggleTheme}
          onBack={() => {
            const exit = profileExitRef.current;
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              if (exit.type === 'chat') {
                setProfileShareUserId(null);
                window.history.back();
                return;
              }
              pushShellTabPathFromStore();
              setHasExplicitChatRoute(false);
              setChatRoute({ mode: 'circle', targetId: 'main' });
              setPhase('home');
              setProfileUserId(null);
              setProfileShareUserId(null);
              return;
            }
            if (exit.type === 'chat') {
              setPhase('chat');
            } else {
              setHasExplicitChatRoute(false);
              setPhase('home');
            }
            setProfileUserId(null);
            setProfileShareUserId(null);
          }}
          onOpenDirectMessage={(peerUserId) => {
            const nextRoute = { mode: 'dm', targetId: peerUserId };
            setChatRoute(nextRoute);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', chatPathForRoute(nextRoute));
              setHasExplicitChatRoute(true);
            }
            setPhase('chat');
            setProfileUserId(null);
          }}
          onInviteVoiceCall={({ peerUserId, displayName }) => {
            setProfileUserId(null);
            goToRoomsAndRequestDmDirectVoice({ peerUserId, displayName });
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              const path = shellPathForTab('rooms');
              if (window.location.pathname !== path) window.history.pushState({}, '', path);
            }
          }}
          onOpenAccountShare={(uid) => {
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushWebPath(profileSharePathForUserId(uid));
            }
            setProfileShareUserId(uid);
            setProfileUserId(uid);
            setPhase('profileShare');
          }}
          onOpenReportUser={(uid) => {
            reportExitRef.current = { type: 'profile', profileUserId: profileUserId };
            pushWebPath(reportPathForUserId(uid));
            setReportTargetUserId(uid);
            setReportMessageMeta(null);
            setPhase('report');
          }}
          onOpenEditContact={(uid) => {
            editContactExitRef.current = { type: 'profile', profileUserId: profileUserId };
            setEditContactUserId(uid);
            setPhase('editContact');
          }}
        />
      </ShellThemeProvider>
    );
  } else if (phase === 'profileShare') {
    const UserAccountShareScreen = require('./screens/UserAccountShareScreen').default;
    const shareUid = profileShareUserId || profileUserId;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        {shareUid ? (
          <UserAccountShareScreen
            targetUserId={shareUid}
            darkMode={resolvedThemeMode === 'dark'}
            onBack={() => {
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.history.back();
                return;
              }
              setProfileShareUserId(null);
              setPhase('profile');
            }}
          />
        ) : null}
      </ShellThemeProvider>
    );
  } else if (phase === 'report') {
    const ReportUserScreen = require('./screens/ReportUserScreen').default;
    inner = reportTargetUserId ? (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <ReportUserScreen
          targetUserId={reportTargetUserId}
          messageReport={reportMessageMeta}
          darkMode={resolvedThemeMode === 'dark'}
          onBack={() => {
            const exit = reportExitRef.current;
            setReportTargetUserId(null);
            setReportMessageMeta(null);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              if (exit.type === 'chat' && exit.chatRoute) {
                window.history.pushState({}, '', chatPathForRoute(exit.chatRoute));
                setChatRoute(exit.chatRoute);
                setHasExplicitChatRoute(true);
                setPhase('chat');
                return;
              }
              if (exit.type === 'profile' && exit.profileUserId) {
                window.history.pushState({}, '', profilePathForUserId(exit.profileUserId));
                setProfileUserId(exit.profileUserId);
                setPhase('profile');
                return;
              }
              pushShellTabPathFromStore();
              setPhase('home');
              return;
            }
            if (exit.type === 'chat' && exit.chatRoute) {
              setChatRoute(exit.chatRoute);
              setPhase('chat');
            } else if (exit.type === 'profile' && exit.profileUserId) {
              setProfileUserId(exit.profileUserId);
              setPhase('profile');
            } else {
              setPhase('home');
            }
          }}
        />
      </ShellThemeProvider>
    ) : null;
  } else if (phase === 'editContact') {
    const EditContactScreen = require('./screens/EditContactScreen').default;
    inner = editContactUserId ? (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <EditContactScreen
          targetUserId={editContactUserId}
          darkMode={resolvedThemeMode === 'dark'}
          onBack={() => {
            const exit = editContactExitRef.current;
            setEditContactUserId(null);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              if (exit.type === 'profile' && exit.profileUserId) {
                window.history.pushState({}, '', profilePathForUserId(exit.profileUserId));
                setProfileUserId(exit.profileUserId);
                setPhase('profile');
                return;
              }
              pushShellTabPathFromStore();
              setPhase('home');
              return;
            }
            if (exit.type === 'profile' && exit.profileUserId) {
              setProfileUserId(exit.profileUserId);
              setPhase('profile');
            } else {
              setPhase('home');
            }
          }}
        />
      </ShellThemeProvider>
    ) : null;
  } else if (phase === 'circlePage' && circlePageSlug) {
    const CircleLandingScreen = require('./screens/CircleLandingScreen').default;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <CircleLandingScreen
          circleSlug={circlePageSlug}
          darkMode={resolvedThemeMode === 'dark'}
          onToggleTheme={toggleTheme}
          onBack={() => {
            setCirclePageSlug(null);
            setActiveTab('chats');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', shellPathForTab('chats'));
            }
            setPhase('home');
          }}
          onOpenChat={(slug) => {
            const raw = typeof slug === 'string' ? slug.trim() : '';
            if (!raw) return;
            const nextRoute = { mode: 'circle', targetId: raw };
            setChatRoute(nextRoute);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', chatPathForRoute(nextRoute));
              setHasExplicitChatRoute(true);
            }
            setCirclePageSlug(null);
            setPhase('chat');
          }}
        />
      </ShellThemeProvider>
    );
  } else if (phase === 'chat') {
    const ChatScreen = require('./screens/ChatScreen').default;
    inner = (
      <ShellThemeProvider
        mode={resolvedThemeMode}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <ChatScreen
          mode={chatRoute.mode}
          targetId={chatRoute.targetId}
          darkMode={resolvedThemeMode === 'dark'}
          onToggleTheme={toggleTheme}
          onSignOut={handleSignOutFromChat}
          onOpenCircleHub={
            Platform.OS === 'web'
              ? (slug) => {
                  const raw = typeof slug === 'string' ? slug.trim() : '';
                  if (!raw) return;
                  pushWebPath(circleHubPath(raw));
                  setCirclePageSlug(raw);
                  setPhase('circlePage');
                }
              : undefined
          }
          onGoHome={() => {
            setActiveTab('chats');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', shellPathForTab('chats'));
              setHasExplicitChatRoute(false);
            }
            setPhase('home');
          }}
          onOpenVoiceRooms={() => {
            setActiveTab('rooms');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', shellPathForTab('rooms'));
              setHasExplicitChatRoute(false);
            }
            setPhase('home');
          }}
          onOpenDirectMessage={(peerUserId) => {
            const nextRoute = { mode: 'dm', targetId: peerUserId };
            setChatRoute(nextRoute);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', chatPathForRoute(nextRoute));
              setHasExplicitChatRoute(true);
            }
            setPhase('chat');
          }}
          onOpenUserProfile={(uid) => {
            profileExitRef.current = { type: 'chat', route: chatRoute };
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushWebPath(profilePathForUserId(uid));
            }
            setProfileShareUserId(null);
            setProfileUserId(uid);
            setPhase('profile');
          }}
          onOpenReportFromChat={(reportedUserId, meta) => {
            reportExitRef.current = {
              type: 'chat',
              chatRoute: { mode: chatRoute.mode, targetId: chatRoute.targetId },
            };
            pushWebPath(reportPathForUserId(reportedUserId));
            setReportTargetUserId(reportedUserId);
            setReportMessageMeta(meta);
            setPhase('report');
          }}
          onOpenReportUser={(uid) => {
            const raw = typeof uid === 'string' ? uid.trim() : '';
            if (!raw) return;
            reportExitRef.current = {
              type: 'chat',
              chatRoute: { mode: chatRoute.mode, targetId: chatRoute.targetId },
            };
            pushWebPath(reportPathForUserId(raw));
            setReportTargetUserId(raw);
            setReportMessageMeta(null);
            setPhase('report');
          }}
        />
      </ShellThemeProvider>
    );
  } else if (phase === 'admin') {
    const AdminWebDashboardScreen = require('./screens/admin/AdminWebDashboardScreen').default;
    inner = (
      <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
        <AdminWebDashboardScreen
          routeTab={adminRoute.tab}
          routeCircleId={adminRoute.circleId}
          routeUsersSection={adminRoute.usersSection}
          routeUserId={adminRoute.userId}
          routeWebSection={adminRoute.webSection}
          routeWebPostSlug={adminRoute.webPostSlug}
          onRouteTabChange={(
            nextTab,
            nextCircleId = null,
            nextUsersSection = 'dashboard',
            nextUserId = null,
            nextWebSection = 'release',
            nextWebPostSlug = null
          ) => {
            const next = {
              tab: ADMIN_TABS.has(String(nextTab || '').toLowerCase()) ? String(nextTab).toLowerCase() : 'dashboard',
              circleId: nextCircleId || null,
              usersSection: nextUsersSection || 'dashboard',
              userId: nextUserId || null,
              webSection: String(nextWebSection || 'release').toLowerCase(),
              webPostSlug: nextWebPostSlug || null,
            };
            setAdminRoute(next);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushWebPath(
                adminPathForTab(next.tab, next.circleId, next.usersSection, next.userId, next.webSection, next.webPostSlug)
              );
            }
          }}
          darkMode={resolvedThemeMode === 'dark'}
          onExit={() => {
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              pushShellTabPathFromStore();
            }
            setPhase('home');
          }}
        />
      </ShellThemeProvider>
    );
  }

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <AppUiLocaleProvider>
            <BottomSheetModalProviderGate>
              {inner}
              {phase !== 'auth' ? <DmP2pCallShell /> : null}
            </BottomSheetModalProviderGate>
          </AppUiLocaleProvider>
        </SafeAreaProvider>
        {Platform.OS !== 'web' && launchOverlayVisible ? (
          <Animated.View
            entering={FadeIn.duration(400)}
            exiting={FadeOut.duration(320)}
            style={styles.bootOverlayHost}
            pointerEvents="auto"
          >
            <AppBootOverlay />
          </Animated.View>
        ) : null}
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  bootOverlayHost: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
  root: {
    flex: 1,
    backgroundColor: '#eef2f7',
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
