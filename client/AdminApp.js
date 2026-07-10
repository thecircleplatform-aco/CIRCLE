import 'react-native-gesture-handler';
import 'react-native-reanimated';
import './setup-reanimated-web.js';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AdminAuthGate from './components/AdminAuthGate';
import AdminWebDashboardScreen from './screens/admin/AdminWebDashboardScreen';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { syncWebBootTheme } from './lib/web/bootTheme';
import { isAdminDesktopApp } from './lib/adminWebOrigin';
import {
  adminPathForTab,
  parseAdminRoute,
  pushAdminWebPath,
} from './src/admin/navigation/adminWebRoutes';
import { ensureSession } from './lib/circleSession';
import { setAuthSession, useAuthStore } from './hooks/useAuthStore';
import { loadStoredAuth, setMemoryAccessToken, signOutCircleLocal } from './lib/circleSession';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { markAdminBootPhase } from './lib/web/adminLoadingShell';

function isAuthPath(pathname) {
  const p = (pathname || '/').replace(/\/$/, '').toLowerCase();
  return (
    p === '/admin/login' ||
    p === '/login' ||
    p === '/forgot-password' ||
    p.startsWith('/reset-password')
  );
}

export default function AdminApp() {
  const systemColorScheme = useColorScheme();
  const { session } = useAuthStore();
  const isAuthenticated = Boolean(session?.accessToken && session?.userId);
  const [themeMode, setThemeMode] = useState('system');
  const [bootReady, setBootReady] = useState(false);
  const [authGateKey, setAuthGateKey] = useState(0);
  const [phase, setPhase] = useState('boot');
  const [adminRoute, setAdminRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return parseAdminRoute('/admin');
    }
    return parseAdminRoute(window.location.pathname);
  });

  const resolvedThemeMode =
    themeMode === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    markAdminBootPhase('react');
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') syncWebBootTheme(resolvedThemeMode);
  }, [resolvedThemeMode]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const pref = await loadThemePref();
        if (alive) setThemeMode(pref);
        const stored = await loadStoredAuth();
        if (stored.accessToken && stored.userId && stored.chatId) {
          setMemoryAccessToken(stored.accessToken);
          setAuthSession({
            userId: stored.userId,
            displayName: stored.displayName || 'Circle user',
            chatId: stored.chatId,
            circleId: stored.circleId,
            email: stored.email,
            isVerified: stored.isVerified,
            accessToken: stored.accessToken,
            requiresCompletion: stored.requiresCompletion,
            needsOnboarding: stored.needsOnboarding,
            avatarUrl: resolveAbsoluteCircleMediaUrl(stored.avatarUrl),
            gender: stored.gender,
            country: stored.country,
          });
        } else {
          await ensureSession().catch(() => null);
        }
      } finally {
        if (alive) {
          setBootReady(true);
          markAdminBootPhase('shell');
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!bootReady) return;
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      setPhase(isAuthenticated ? 'admin' : 'auth');
      return;
    }
    let path = window.location.pathname;
    if (isAdminDesktopApp()) {
      const normalized = path.replace(/\/$/, '').toLowerCase();
      if (normalized === '' || normalized === '/index.html') {
        path = isAuthenticated ? '/admin' : '/admin/login';
        pushAdminWebPath(path);
      }
    }
    if (isAuthPath(path)) {
      if (isAuthenticated) {
        const next = '/admin';
        pushAdminWebPath(next);
        setAdminRoute(parseAdminRoute(next));
        setPhase('admin');
        return;
      }
      setPhase('auth');
      return;
    }
    if (!isAuthenticated) {
      pushAdminWebPath('/admin/login');
      setPhase('auth');
      return;
    }
    setAdminRoute(parseAdminRoute(path));
    setPhase(isAuthenticated ? 'admin' : 'auth');
  }, [bootReady, isAuthenticated]);

  const onAuthenticated = useCallback(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (isAuthPath(path)) {
        const next = '/admin';
        pushAdminWebPath(next);
        setAdminRoute(parseAdminRoute(next));
      } else {
        setAdminRoute(parseAdminRoute(path));
      }
    }
    setPhase('admin');
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      const path = window.location.pathname;
      if (isAuthPath(path)) {
        setPhase('auth');
        return;
      }
      setAdminRoute(parseAdminRoute(path));
      setPhase(isAuthenticated ? 'admin' : 'auth');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isAuthenticated]);

  const setShellMode = useCallback((next) => {
    const m = next === 'system' ? 'system' : next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
    if (Platform.OS === 'web') {
      const resolved = m === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : m;
      syncWebBootTheme(resolved);
    }
  }, [systemColorScheme]);

  useEffect(() => {
    if (!bootReady) return;
    if (phase === 'auth') markAdminBootPhase('ready');
  }, [bootReady, phase]);

  const toggleTheme = useCallback(() => {
    setShellMode(resolvedThemeMode === 'dark' ? 'light' : 'dark');
  }, [resolvedThemeMode, setShellMode]);

  if (!bootReady) {
    return (
      <View
        style={[
          styles.boot,
          { backgroundColor: resolvedThemeMode === 'dark' ? '#020617' : '#f8fafc' },
        ]}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <AppUiLocaleProvider>
        <GestureHandlerRootView
          style={[
            styles.root,
            { backgroundColor: resolvedThemeMode === 'dark' ? '#020617' : '#ffffff' },
          ]}
        >
          <ShellThemeProvider
            mode={resolvedThemeMode}
            preference={themeMode}
            onToggleTheme={toggleTheme}
            onSetMode={setShellMode}
          >
            {phase === 'auth' ? (
              <AdminAuthGate key={authGateKey} onAuthenticated={onAuthenticated} />
            ) : (
              <AdminWebDashboardScreen
                darkMode={resolvedThemeMode === 'dark'}
                routeTab={adminRoute.tab}
                routeCircleId={adminRoute.circleId}
                routeUsersSection={adminRoute.usersSection}
                routeUserId={adminRoute.userId}
                routeWebSection={adminRoute.webSection}
                routeWebPostSlug={adminRoute.webPostSlug}
                onExit={() => {
                  void signOutCircleLocal(session?.userId).then(() => {
                    pushAdminWebPath('/admin/login');
                    setPhase('auth');
                    setAuthGateKey((k) => k + 1);
                  });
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
                  if (Platform.OS === 'web') pushAdminWebPath(path);
                }}
              />
            )}
          </ShellThemeProvider>
        </GestureHandlerRootView>
      </AppUiLocaleProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  boot: { flex: 1 },
});
