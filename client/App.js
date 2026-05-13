import { useAppInitialization, AppPhase } from './hooks/useAppInitialization';
import { PhaseWrapper } from './components/PhaseWrapper';
import { ToastContainer } from './components/ToastContainer';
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
import { ensureNativeCircleMediaLayout } from './lib/circleMediaFolders';
import { prefetchRealtimeVoiceWorkerUrl } from './lib/realtimeVoiceApi';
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
  const { 
    phase, setPhase, isReady, themeMode, setThemeMode, resolvedThemeMode, session 
  } = useAppInitialization();

  const [launchOverlayVisible, setLaunchOverlayVisible] = useState(false);
  const [adminRoute, setAdminRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return { tab: 'dashboard', circleId: null, usersSection: 'dashboard', userId: null, webSection: 'release', webPostSlug: null };
    return parseAdminRoute(window.location.pathname);
  });
  const [chatRoute, setChatRoute] = useState(() => readInitialChatRoute());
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
  const [reportMessageMeta, setReportMessageMeta] = useState(null);
  const [editContactUserId, setEditContactUserId] = useState(null);
  const [noteComposerTargetId, setNoteComposerTargetId] = useState(null);
  const reportExitRef = useRef({ type: 'home', profileUserId: null });
  const editContactExitRef = useRef({ type: 'home', profileUserId: null });
  const noteComposerExitRef = useRef({ type: 'profile', profileUserId: null });
  const [hasExplicitChatRoute, setHasExplicitChatRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return parseChatRoute(window.location.pathname) != null;
  });

  const pwaSwUpdatePromptedRef = useRef(false);
  const systemColorScheme = useColorScheme();

  useEffect(() => {
    if (isReady && Platform.OS !== 'web') {
      setLaunchOverlayVisible(true);
    }
  }, [isReady]);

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

  const handleSignOutFromChat = useCallback(async () => {
    const bearer = getMemoryAccessToken();
    try { await clearRegisteredPushFromServer(bearer); } catch (e) { console.warn('[app] push unregister', e); }
    try { await clearAuthBundle(); } catch (e) { console.warn('[app] sign out', e); }
    setMemoryAccessToken(null);
    setAuthSession(null);
    pushWebPath('/login');
    setPhase('auth');
  }, [setPhase]);

  const openAiSupportFullScreen = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') pushWebPath(AI_SUPPORT_PATH);
    setPhase('aiSupport');
  }, [setPhase]);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const base = prev === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : prev;
      const next = base === 'dark' ? 'light' : 'dark';
      void saveThemePref(next);
      return next;
    });
  }, [systemColorScheme, setThemeMode]);

  const setShellMode = useCallback((next) => {
    const m = next === 'system' ? 'system' : next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
  }, [setThemeMode]);

  const onWebAuthenticated = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const pathname = window.location.pathname;
      if (pathname === '/admin' || pathname.startsWith('/admin/')) { setAdminRoute(parseAdminRoute(pathname)); setPhase('admin'); return; }
      const shareId = parseProfileShareRoute(pathname);
      if (shareId) { profileExitRef.current = { type: 'home' }; setProfileShareUserId(shareId); setProfileUserId(shareId); setPhase('profileShare'); return; }
      const reportId = parseReportUserRoute(pathname);
      if (reportId) { reportExitRef.current = { type: 'home', profileUserId: null }; setReportTargetUserId(reportId); setReportMessageMeta(null); setPhase('report'); return; }
      const profileId = parseProfileUserRoute(pathname);
      if (profileId) { profileExitRef.current = { type: 'home' }; setProfileShareUserId(null); setProfileUserId(profileId); setPhase('profile'); return; }
      const circleHubSlugAuth = parseCircleHubRoute(pathname);
      if (circleHubSlugAuth) { setCirclePageSlug(circleHubSlugAuth); setPhase('circlePage'); return; }
      if (isAiSupportShellPath(pathname)) { setPhase('aiSupport'); return; }
      const shellTabAuth = parseShellTabFromAnyPath(pathname);
      if (shellTabAuth) setActiveTab(shellTabAuth);
    }
    setPhase('home');
  }, [setPhase]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    setChatOpenFromPushListener((route) => {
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

  if (!isReady) return null;

  return (
    <RootErrorBoundary>
      <SafeAreaProvider>
        <GestureHandlerRootView style={styles.root}>
          <AppUiLocaleProvider>
            <BottomSheetModalProviderGate>
              <View style={styles.flex}>
                <PhaseWrapper visible={phase === 'auth'}>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    <AuthGate onAuthenticated={onWebAuthenticated} />
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'home'}>
                  <ShellThemeProvider mode={resolvedThemeMode} onToggleTheme={toggleTheme} onSetMode={setShellMode}>
                    {(() => {
                      const AppShell = require('./components/AppShell').default;
                      return (
                        <AppShell
                          onOpenCircle={(id) => {
                            const route = id.startsWith('dm:') ? { mode: 'dm', targetId: id.slice(3) } : id.startsWith('group:') ? { mode: 'group', targetId: id.slice(6) } : { mode: 'circle', targetId: id };
                            setChatRoute(route);
                            if (Platform.OS === 'web') pushWebPath(chatPathForRoute(route));
                            setPhase('chat');
                          }}
                          onOpenUserProfile={(uid) => { profileExitRef.current = { type: 'home' }; if (Platform.OS === 'web') pushWebPath(profilePathForUserId(uid)); setProfileUserId(uid); setPhase('profile'); }}
                          onOpenReportUser={(uid) => { reportExitRef.current = { type: 'home' }; pushWebPath(reportPathForUserId(uid)); setReportTargetUserId(uid); setPhase('report'); }}
                          onSignOut={handleSignOutFromChat}
                          onOpenAiSupportFullScreen={openAiSupportFullScreen}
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
                        />
                      );
                    })()}
                  </ShellThemeProvider>
                </PhaseWrapper>

                <PhaseWrapper visible={phase === 'profile'}>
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
                          onOpenNoteComposer={(uid) => {
                            noteComposerExitRef.current = { type: 'profile', profileUserId: profileUserId };
                            setNoteComposerTargetId(uid);
                            setPhase('noteComposer');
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

                <DmP2pCallShell />
                <ToastContainer />
                {launchOverlayVisible && <AppBootOverlay onDismiss={() => setLaunchOverlayVisible(false)} />}
              </View>
            </BottomSheetModalProviderGate>
          </AppUiLocaleProvider>
        </GestureHandlerRootView>
      </SafeAreaProvider>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
