import 'react-native-gesture-handler';
import '@expo/metro-runtime';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { chatPathForRoute, parseChatRoute, readInitialChatRoute } from './lib/chatRoute';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setAuthSession } from './hooks/useAuthStore';
import { clearAuthBundle, loadStoredAuth, setMemoryAccessToken } from './lib/circleSession';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { setActiveTab } from './hooks/useNavigationStore';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import AuthGate from './components/AuthGate';
import PublicHomePage from './screens/PublicHomePage';

function pushWebPath(pathname) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== pathname) {
    window.history.pushState({}, '', pathname);
  }
}

function webAuthPhaseForPath() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'auth';
  const pathname = (window.location.pathname || '/').replace(/\/$/, '').toLowerCase();
  if (pathname === '/login' || pathname === '/signup' || pathname === '/register') return 'auth';
  return 'public';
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
  const [phase, setPhase] = useState(() => webAuthPhaseForPath());
  const [themeMode, setThemeMode] = useState('light');
  const [chatRoute, setChatRoute] = useState(() => readInitialChatRoute());
  const [hasExplicitChatRoute, setHasExplicitChatRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    return parseChatRoute(window.location.pathname) != null;
  });

  const handleSignOutFromChat = useCallback(async () => {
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

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      void saveThemePref(next);
      return next;
    });
  }, []);

  const setShellMode = useCallback((next) => {
    const m = next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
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
          });
          setPhase(hasExplicitChatRoute ? 'chat' : 'home');
          return;
        }
        setPhase(webAuthPhaseForPath());
      } catch (e) {
        console.warn('[app] boot', e);
        if (alive) setPhase(webAuthPhaseForPath());
      }
    })();
    return () => {
      alive = false;
    };
  }, [hasExplicitChatRoute]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const next = parseChatRoute(window.location.pathname);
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

  let inner;
  if (phase === 'auth') {
    inner = <AuthGate onAuthenticated={() => setPhase('home')} />;
  } else if (phase === 'public') {
    inner = (
      <PublicHomePage
        onSignIn={() => {
          pushWebPath('/login');
          setPhase('auth');
        }}
        onCreateAccount={() => {
          pushWebPath('/signup');
          setPhase('auth');
        }}
      />
    );
  } else if (phase === 'home') {
    const AppShell = require('./components/AppShell').default;
    inner = (
      <ShellThemeProvider
        mode={themeMode === 'dark' ? 'dark' : 'light'}
        onToggleTheme={toggleTheme}
        onSetMode={setShellMode}
      >
        <AppShell
          onOpenCircle={(targetId) => {
            const nextRoute =
              typeof targetId === 'string' && targetId.startsWith('dm:')
                ? { mode: 'dm', targetId: targetId.slice(3) }
                : { mode: 'circle', targetId };
            setChatRoute(nextRoute);
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.pushState({}, '', chatPathForRoute(nextRoute));
              setHasExplicitChatRoute(true);
            }
            setPhase('chat');
          }}
          onSignOut={handleSignOutFromChat}
        />
      </ShellThemeProvider>
    );
  } else {
    const ChatScreen = require('./screens/ChatScreen').default;
    inner = (
      <ChatScreen
        mode={chatRoute.mode}
        targetId={chatRoute.targetId}
        darkMode={themeMode === 'dark'}
        onToggleTheme={toggleTheme}
        onSignOut={handleSignOutFromChat}
        onGoHome={() => {
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
            setHasExplicitChatRoute(false);
          }
          setPhase('home');
        }}
        onOpenVoiceRooms={() => {
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.history.pushState({}, '', '/');
            setHasExplicitChatRoute(false);
          }
          setActiveTab('rooms');
          setPhase('home');
        }}
      />
    );
  }

  return (
    <RootErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          {Platform.OS === 'web' ? (
            inner
          ) : (
            <BottomSheetModalProvider>{inner}</BottomSheetModalProvider>
          )}
        </SafeAreaProvider>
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
