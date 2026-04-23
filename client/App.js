import 'react-native-gesture-handler';
import '@expo/metro-runtime';
import { BottomSheetModalProviderGate } from './components/BottomSheetModalProviderGate';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { Platform, StyleSheet, Text, View, useColorScheme } from 'react-native';
import {
  chatPathForRoute,
  parseChatRoute,
  parseProfileShareRoute,
  parseProfileUserRoute,
  parseReportUserRoute,
  parseShellTabPath,
  profilePathForUserId,
  profileSharePathForUserId,
  readInitialChatRoute,
  reportPathForUserId,
  shellPathForTab,
} from './lib/chatRoute';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setAuthSession } from './hooks/useAuthStore';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { clearRegisteredPushFromServer, startCirclePushListeners } from './lib/circlePush';
import { clearAuthBundle, getMemoryAccessToken, loadStoredAuth, setMemoryAccessToken } from './lib/circleSession';
import { setChatOpenFromPushListener } from './lib/pushNavigationBus';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { getNavigationState, requestDmDirectVoiceCall, setActiveTab } from './hooks/useNavigationStore';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import AuthGate from './components/AuthGate';
import AppBootOverlay from './components/AppBootOverlay';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function pushWebPath(pathname) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== pathname) {
    window.history.pushState({}, '', pathname);
  }
}

/** Web: main shell URL matches bottom tab (`/chats`, `/you`, …). */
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
  const tab = parseShellTabPath(window.location.pathname);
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
  const [reportMessageMeta, setReportMessageMeta] = useState(null);
  const [editContactUserId, setEditContactUserId] = useState(null);
  /** `{ type: 'profile', profileUserId }` when report was opened from a profile; else `{ type: 'home' }`. */
  const reportExitRef = useRef({ type: 'home', profileUserId: null });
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
      const shellTabAuth = parseShellTabPath(pathname);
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

  useEffect(() => {
    if (Platform.OS === 'web' || !launchOverlayVisible) return;
    const t = setTimeout(() => setLaunchOverlayVisible(false), 520);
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
      const shellPop = parseShellTabPath(pathname);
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
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('[pwa] service worker registration failed', err);
      });
    });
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
            setActiveTab('rooms');
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', shellPathForTab('rooms'));
              setHasExplicitChatRoute(false);
            }
            setPhase('home');
            setProfileUserId(null);
            requestDmDirectVoiceCall({ peerUserId, displayName });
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
        />
      </ShellThemeProvider>
    );
  }

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <AppUiLocaleProvider>
            <BottomSheetModalProviderGate>{inner}</BottomSheetModalProviderGate>
          </AppUiLocaleProvider>
        </SafeAreaProvider>
        {launchOverlayVisible ? <AppBootOverlay /> : null}
      </GestureHandlerRootView>
    </RootErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0f172a',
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
