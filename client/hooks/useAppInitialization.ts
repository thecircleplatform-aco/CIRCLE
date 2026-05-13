import { useEffect, useState, useCallback, useRef } from 'react';
import { Platform, useColorScheme } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { useAuthStore, setAuthSession } from './hooks/useAuthStore';
import { loadStoredAuth, setMemoryAccessToken, getMemoryAccessToken, clearAuthBundle, subscribeAuthInvalid } from './lib/circleSession';
import { loadThemePref, saveThemePref } from './lib/themePref';
import { resolveAbsoluteCircleMediaUrl } from './lib/circleApiEnv';
import { prefetchRealtimeVoiceWorkerUrl } from './lib/realtimeVoiceApi';
import { ensureNativeCircleMediaLayout } from './lib/circleMediaFolders';
import { configureRevenueCat } from './lib/revenueCat';
import { clearRegisteredPushFromServer } from './lib/circlePush';
import { 
  parseAdminRoute, 
  parseProfileShareRoute, 
  parseReportUserRoute, 
  parseProfileUserRoute, 
  parseCircleHubRoute, 
  isAiSupportShellPath, 
  parseShellTabFromAnyPath,
  parseChatRoute
} from './lib/chatRoute';
import { setActiveTab } from './hooks/useNavigationStore';

export type AppPhase = 'auth' | 'home' | 'chat' | 'admin' | 'aiSupport' | 'profile' | 'profileShare' | 'report' | 'circlePage' | 'editContact' | 'noteComposer';

export function useAppInitialization() {
  const [phase, setPhase] = useState<AppPhase>('auth');
  const [isReady, setIsReady] = useState(false);
  const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>('system');
  const systemColorScheme = useColorScheme();
  const { session } = useAuthStore();

  const syncShellTabFromLocationUrl = useCallback(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
    const tab = parseShellTabFromAnyPath(window.location.pathname);
    if (!tab) return false;
    setActiveTab(tab);
    return true;
  }, []);

  const webAuthPhaseForPath = useCallback((): AppPhase => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return 'auth';
    const pathname = (window.location.pathname || '/').replace(/\/$/, '').toLowerCase();
    if (pathname === '/login' || pathname === '/signup' || pathname === '/register') return 'auth';
    return 'auth';
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        // Initial setup
        void prefetchRealtimeVoiceWorkerUrl();
        if (Platform.OS !== 'web') {
          void ensureNativeCircleMediaLayout().catch(() => {});
        }

        // Theme
        const t = await loadThemePref();
        if (alive) setThemeMode(t as any);

        // Auth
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

          // Route handling on boot
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            const path = window.location.pathname;
            if (path === '/admin' || path.startsWith('/admin/')) {
              setPhase('admin');
            } else if (parseProfileShareRoute(path)) {
              setPhase('profileShare');
            } else if (parseReportUserRoute(path)) {
              setPhase('report');
            } else if (parseProfileUserRoute(path)) {
              setPhase('profile');
            } else if (parseCircleHubRoute(path)) {
              setPhase('circlePage');
            } else if (isAiSupportShellPath(path)) {
              setPhase('aiSupport');
            } else if (syncShellTabFromLocationUrl()) {
              setPhase('home');
            } else if (parseChatRoute(path)) {
              setPhase('chat');
            } else {
              setPhase('home');
            }
          } else {
            setPhase('home');
          }
        } else {
          setPhase(webAuthPhaseForPath());
        }
      } catch (e) {
        console.warn('[app] boot error', e);
        setPhase(webAuthPhaseForPath());
      } finally {
        if (alive) setIsReady(true);
      }
    })();

    return () => { alive = false; };
  }, [syncShellTabFromLocationUrl, webAuthPhaseForPath]);

  // Auth invalidation listener
  useEffect(() => {
    return subscribeAuthInvalid(() => {
      setMemoryAccessToken(null);
      setAuthSession(null);
      setPhase('auth');
    });
  }, []);

  return {
    phase,
    setPhase,
    isReady,
    themeMode,
    setThemeMode,
    resolvedThemeMode: themeMode === 'system' ? (systemColorScheme === 'dark' ? 'dark' : 'light') : themeMode,
    session
  };
}
