import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform } from 'react-native';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import MultiStepRegisterScreen from '../screens/MultiStepRegisterScreen';
import CompleteLegacyAccountScreen from '../screens/CompleteLegacyAccountScreen';
import WelcomeOnboardingScreen from '../screens/WelcomeOnboardingScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import type { AuthSuccess } from '../lib/authApi';
import { profileMediaUri } from './profile/profileMediaUri';
import { consumePendingNewAccountRegistration } from '../lib/circleMultiAccount';
import { loadStoredAuth, setMemoryAccessToken } from '../lib/circleSession';
import { setAuthSession } from '../hooks/useAuthStore';
import { shellPathForTab } from '../lib/chatRoute';

type AuthPhase = 'login' | 'register' | 'forgotPassword' | 'legacy' | 'onboarding' | 'ready';

type Props = {
  onAuthenticated: () => void;
  variant?: 'consumer' | 'admin';
};

function pushWeb(pathname: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.pathname !== pathname) {
    window.history.pushState({}, '', pathname);
  }
}

export default function AuthGate({ onAuthenticated, variant = 'consumer' }: Props) {
  const isAdminAuth = variant === 'admin';
  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;

  const [phase, setPhase] = useState<AuthPhase>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return 'login';
    const p = (window.location.pathname || '/').replace(/\/$/, '').toLowerCase();
    if (!isAdminAuth && (p === '/signup' || p === '/register')) return 'register';
    if (p === '/forgot-password') return 'forgotPassword';
    if (p === '/reset-password') return 'forgotPassword';
    return 'login';
  });

  useEffect(() => {
    let alive = true;
    void (async () => {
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
          avatarUrl: profileMediaUri(a.avatarUrl),
          profileBannerUrl: profileMediaUri(a.profileBannerUrl),
          gender: a.gender,
          country: a.country,
        });
        if (a.requiresCompletion && !isAdminAuth) {
          setPhase('legacy');
          return;
        }
        if (a.needsOnboarding && !isAdminAuth) {
          setPhase('onboarding');
          return;
        }
        setPhase('ready');
        onAuthenticatedRef.current();
        return;
      }
      if (!isAdminAuth && consumePendingNewAccountRegistration()) {
        pushWeb('/signup');
        setPhase('register');
        return;
      }
      setPhase('login');
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phase === 'ready') return false;
      if (phase === 'register') {
        pushWeb('/login');
        setPhase('login');
        return true;
      }
      if (phase === 'forgotPassword') {
        pushWeb('/login');
        setPhase('login');
        return true;
      }
      if (phase === 'login') {
        if (isAdminAuth) return true;
        pushWeb('/signup');
        setPhase('register');
        return true;
      }
      if (phase === 'legacy' || phase === 'onboarding') {
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [phase, isAdminAuth]);

  if (phase === 'register' && !isAdminAuth) {
    return (
      <MultiStepRegisterScreen
        onGoSignIn={() => {
          pushWeb('/login');
          setPhase('login');
        }}
        onComplete={(auth: AuthSuccess) => {
          if (auth.requiresCompletion) {
            setPhase('legacy');
            return;
          }
          if (auth.needsOnboarding) {
            setPhase('onboarding');
            return;
          }
          setPhase('ready');
          pushWeb(shellPathForTab('chats'));
          onAuthenticatedRef.current();
        }}
      />
    );
  }

  if (phase === 'legacy') {
    return (
      <CompleteLegacyAccountScreen
        onDone={() => {
          setPhase('onboarding');
        }}
      />
    );
  }

  if (phase === 'onboarding') {
    return (
      <WelcomeOnboardingScreen
        onDone={() => {
          setPhase('ready');
          pushWeb(shellPathForTab('chats'));
          onAuthenticatedRef.current();
        }}
      />
    );
  }

  if (phase === 'forgotPassword') {
    const initialToken =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('token') || undefined
        : undefined;
    return (
      <ForgotPasswordScreen
        onBack={() => {
          pushWeb(isAdminAuth ? '/admin' : '/login');
          setPhase('login');
        }}
        initialToken={initialToken}
      />
    );
  }

  if (phase === 'ready') {
    return null;
  }

  const finishAuth = (auth: AuthSuccess) => {
    if (!isAdminAuth && auth.requiresCompletion) {
      setPhase('legacy');
      return;
    }
    if (!isAdminAuth && auth.needsOnboarding) {
      setPhase('onboarding');
      return;
    }
    setPhase('ready');
    pushWeb(isAdminAuth ? '/admin' : shellPathForTab('chats'));
    onAuthenticatedRef.current();
  };

  return (
    <LoginScreen
      variant={isAdminAuth ? 'admin' : 'consumer'}
      onBack={() => {
        if (isAdminAuth) return;
        pushWeb('/signup');
        setPhase('register');
      }}
      onComplete={finishAuth}
      onForgotPassword={() => {
        pushWeb('/forgot-password');
        setPhase('forgotPassword');
      }}
    />
  );
}
