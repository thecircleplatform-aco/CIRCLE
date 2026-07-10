import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { markAdminBootPhase } from '../lib/web/adminLoadingShell';

import AdminSignInScreen from '../screens/admin/AdminSignInScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import type { AuthSuccess } from '../lib/authApi';
import { profileMediaUri } from './profile/profileMediaUri';
import { loadStoredAuth, setMemoryAccessToken } from '../lib/circleSession';
import { setAuthSession } from '../hooks/useAuthStore';
import { pushAdminWebPath } from '../src/admin/navigation/adminWebRoutes';

type AdminAuthPhase = 'login' | 'forgotPassword' | 'ready';

type Props = {
  onAuthenticated: () => void;
};

function pushAdminAuthPath(pathname: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    pushAdminWebPath(pathname);
  }
}

/** Operator-only auth gate for Circle Admin — never shows consumer sign-up or QR login. */
export default function AdminAuthGate({ onAuthenticated }: Props) {
  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;

  const [phase, setPhase] = useState<AdminAuthPhase>(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return 'login';
    const p = (window.location.pathname || '/').replace(/\/$/, '').toLowerCase();
    if (p === '/forgot-password' || p === '/reset-password') return 'forgotPassword';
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
        setPhase('ready');
        onAuthenticatedRef.current();
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const finishAuth = (_auth: AuthSuccess) => {
    setPhase('ready');
    pushAdminAuthPath('/admin');
    onAuthenticatedRef.current();
  };

  useEffect(() => {
    if (phase === 'login' || phase === 'forgotPassword') {
      markAdminBootPhase('ready');
    }
  }, [phase]);

  if (phase === 'forgotPassword') {
    const initialToken =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('token') || undefined
        : undefined;
    return (
      <ForgotPasswordScreen
        onBack={() => {
          pushAdminAuthPath('/admin/login');
          setPhase('login');
        }}
        initialToken={initialToken}
      />
    );
  }

  if (phase === 'ready') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#020617' }}>
        <ActivityIndicator color="#38bdf8" />
      </View>
    );
  }

  return (
    <AdminSignInScreen
      onComplete={finishAuth}
      onForgotPassword={() => {
        pushAdminAuthPath('/forgot-password');
        setPhase('forgotPassword');
      }}
    />
  );
}
