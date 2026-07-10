import { useEffect, useState, useCallback } from 'react';
import { InteractionManager, Platform } from 'react-native';
import { useAuthStore, setAuthSession } from './useAuthStore';
import { useSystemColorScheme } from './useSystemColorScheme';
import type { SplashState } from '../components/web/splash/SplashSystem';
import { setWebLoadingShellStatus } from '../lib/web/loadingShell';
import { loadStoredAuth, setMemoryAccessToken, getMemoryAccessToken, clearAuthBundle, subscribeAuthInvalid } from '../lib/circleSession';
import { loadThemePref, saveThemePref } from '../lib/themePref';
import { readWebThemePrefSync, resolveBootColorMode, syncWebBootTheme } from '../lib/web/bootTheme';
import { resolveAbsoluteCircleMediaUrl } from '../lib/circleApiEnv';
import { prefetchRealtimeVoiceWorkerUrl } from '../lib/realtimeVoiceApi';
import { warmCircleDataCache } from '../lib/circleDataCacheWarm';
import { ensureNativeCircleMediaLayout } from '../lib/circleMediaFolders';
import { devFastBoot, fastNativeBoot } from '../lib/devFastBoot';
import { clearRegisteredPushFromServer } from '../lib/circlePush';
import {
  parseProfileShareRoute, 
  parseReportUserRoute, 
  parseProfileUserRoute, 
  parseCircleHubRoute, 
  isAiSupportShellPath,
  isAdminWebPath,
  parseShellTabFromAnyPath,
  parseChatRoute,
  parseMessageThreadRoute,
  normalizeWebLocationPath,
} from '../lib/chatRoute';
import { shouldUseDesktopChatsSplit } from '../lib/desktopChatsLayout';
import { setActiveTab } from './useNavigationStore';
import { isStudioPreview } from '../lib/studioPreviewRuntime';
import { ensureStudioPreviewAuth } from '../lib/studioPreviewAuth';
import { prepareShellNavForBoot } from '../lib/appShellNavigationStorage';

export type AppPhase =
  | 'auth'
  | 'home'
  | 'chat'
  | 'chatThread'
  | 'admin'
  | 'aiSupport'
  | 'profile'
  | 'profileShare'
  | 'report'
  | 'circlePage'
  | 'privateCircleHub'
  | 'miniCircle'
  | 'editContact'
  | 'noteComposer';

export function useAppInitialization() {
  const [phase, setPhase] = useState<AppPhase>('auth');
  const [isReady, setIsReady] = useState(false);
  const [bootSplashState, setBootSplashState] = useState<SplashState>('cold');
  const [themeMode, setThemeMode] = useState<'system' | 'light' | 'dark'>(() =>
    Platform.OS === 'web' ? readWebThemePrefSync() : 'system'
  );
  const systemColorScheme = useSystemColorScheme();

  const resolvedThemeMode = themeMode === 'system' ? systemColorScheme : themeMode;

  useEffect(() => {
    if (Platform.OS === 'web') syncWebBootTheme(resolvedThemeMode);
  }, [resolvedThemeMode]);
  const { session } = useAuthStore();

  const setBootSplash = useCallback((state: SplashState, message?: string) => {
    setBootSplashState(state);
    if (Platform.OS === 'web' && message) setWebLoadingShellStatus(message);
  }, []);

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
    // /admin without a session: show sign-in (onWebAuthenticated returns to admin after login).
    if (isAdminWebPath(pathname)) return 'auth';
    return 'auth';
  }, []);

  useEffect(() => {
    let alive = true;
    const skipBootSplash = devFastBoot || fastNativeBoot;
    (async () => {
      try {
        if (!skipBootSplash) {
          const desktopShell =
            Platform.OS === 'web' &&
            typeof window !== 'undefined' &&
            String(window.location.hostname || '').toLowerCase() === 'circle.local';
          if (
            Platform.OS === 'web' &&
            typeof navigator !== 'undefined' &&
            !navigator.onLine &&
            !desktopShell
          ) {
            setBootSplash('offline', 'You are offline');
          } else {
            setBootSplash('cold', 'Connecting your Circle...');
          }
        }

        const deferHeavyBoot = () => {
          void prefetchRealtimeVoiceWorkerUrl();
          if (Platform.OS !== 'web') {
            void ensureNativeCircleMediaLayout().catch(() => {});
          }
        };
        InteractionManager.runAfterInteractions(deferHeavyBoot);

        if (!skipBootSplash) setBootSplash('syncing', 'Preparing conversations...');
        if (isStudioPreview()) {
          await ensureStudioPreviewAuth();
        }
        const [t, a] = await Promise.all([loadThemePref(), loadStoredAuth()]);
        if (alive) {
          setThemeMode(t as 'system' | 'light' | 'dark');
          syncWebBootTheme(resolveBootColorMode(t as 'system' | 'light' | 'dark', systemColorScheme));
        }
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
          warmCircleDataCache(a.userId);

          // Route handling on boot
          if (Platform.OS === 'web' && typeof window !== 'undefined') {
            const path = normalizeWebLocationPath(window.location.pathname);
            if (parseProfileShareRoute(path)) {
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
            } else if (parseMessageThreadRoute(path)) {
              setPhase('chatThread');
            } else if (parseChatRoute(path)) {
              if (shouldUseDesktopChatsSplit()) {
                setActiveTab('chats');
                setPhase('home');
              } else {
                setPhase('chat');
              }
            } else {
              setPhase('home');
            }
          } else {
            const shellNav = await prepareShellNavForBoot(a.userId);
            if (shellNav) {
              setActiveTab(shellNav.activeTab);
              setPhase(shellNav.phase);
            } else {
              setPhase('home');
            }
          }
        } else {
          setBootSplash('auth', 'Securing your account...');
          setPhase(webAuthPhaseForPath());
        }
      } catch (e) {
        console.warn('[app] boot error', e);
        setBootSplash('auth', 'Almost there...');
        setPhase(webAuthPhaseForPath());
      } finally {
        if (alive) {
          if (!skipBootSplash) setBootSplash('syncing', 'Syncing your world...');
          setIsReady(true);
        }
      }
    })();

    return () => { alive = false; };
  }, [syncShellTabFromLocationUrl, webAuthPhaseForPath, setBootSplash]);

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
    bootSplashState,
    setBootSplashState,
    themeMode,
    setThemeMode,
    resolvedThemeMode,
    session,
  };
}
