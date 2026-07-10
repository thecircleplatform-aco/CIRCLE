import 'react-native-gesture-handler';
import 'react-native-reanimated';
import './setup-reanimated-web.js';
import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, View, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AdminWebDashboardScreen from './screens/admin/AdminWebDashboardScreen';
import { ShellThemeProvider } from './contexts/ShellThemeContext';
import { AppUiLocaleProvider } from './contexts/AppUiLocaleContext';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { syncWebBootTheme } from './lib/web/bootTheme';
import {
  adminPathForTab,
  parseAdminRoute,
  pushAdminWebPath,
} from './src/admin/navigation/adminWebRoutes';
import { ensureSession } from './lib/circleSession';
import { setAuthSession } from './hooks/useAuthStore';
import { loadStoredAuth, setMemoryAccessToken } from './lib/circleSession';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { isAdminSecureDesktopApp, isAdminSkipAuthPreview } from './lib/adminWebOrigin';
import { markAdminBootPhase } from './lib/web/adminLoadingShell';

const fastSecureBoot = isAdminSecureDesktopApp() && isAdminSkipAuthPreview();

/** Circle Admin Secure — dashboard only (no login gate in v1 preview). */
export default function AdminSecureApp() {
  const systemColorScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState('system');
  const [bootReady, setBootReady] = useState(fastSecureBoot);
  const [adminRoute, setAdminRoute] = useState(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return parseAdminRoute('/admin');
    }
    const path = window.location.pathname || '/admin';
    return parseAdminRoute(path.startsWith('/admin') ? path : '/admin');
  });

  const resolvedThemeMode =
    themeMode === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : themeMode;

  useEffect(() => {
    if (fastSecureBoot) markAdminBootPhase('shell');
  }, []);

  useEffect(() => {
    markAdminBootPhase('react');
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') syncWebBootTheme(resolvedThemeMode);
  }, [resolvedThemeMode]);

  useEffect(() => {
    let alive = true;
    void (async () => {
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
    if (!bootReady || Platform.OS !== 'web' || typeof window === 'undefined') return;
    let path = window.location.pathname || '/';
    if (isAdminSecureDesktopApp()) {
      const normalized = path.replace(/\/$/, '').toLowerCase();
      if (normalized === '' || normalized === '/index.html') {
        path = '/admin';
        pushAdminWebPath(path);
        setAdminRoute(parseAdminRoute(path));
      }
    }
  }, [bootReady]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onPop = () => {
      setAdminRoute(parseAdminRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const setShellMode = useCallback((next) => {
    const m = next === 'system' ? 'system' : next === 'dark' ? 'dark' : 'light';
    setThemeMode(m);
    void saveThemePref(m);
    if (Platform.OS === 'web') {
      const resolved = m === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : m;
      syncWebBootTheme(resolved);
    }
  }, [systemColorScheme]);

  const toggleTheme = useCallback(() => {
    setShellMode(resolvedThemeMode === 'dark' ? 'light' : 'dark');
  }, [resolvedThemeMode, setShellMode]);

  if (!bootReady) {
    if (Platform.OS === 'web') return null;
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
            <AdminWebDashboardScreen
              darkMode={resolvedThemeMode === 'dark'}
              routeTab={adminRoute.tab}
              routeCircleId={adminRoute.circleId}
              routeUsersSection={adminRoute.usersSection}
              routeUserId={adminRoute.userId}
              routeWebSection={adminRoute.webSection}
              routeWebPostSlug={adminRoute.webPostSlug}
              onExit={() => {
                if (isAdminSecureDesktopApp() && typeof window !== 'undefined') {
                  window.close?.();
                }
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
