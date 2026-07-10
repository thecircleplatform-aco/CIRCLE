import React, { useCallback, useState } from 'react';

import CircleIntroductionExperience from '../components/guide/onboarding/CircleIntroductionExperience';
import { completeOnboarding } from '../lib/authApi';
import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';

type Props = {
  onDone: () => void;
};

export default function WelcomeOnboardingScreen({ onDone }: Props) {
  const { session } = useAuthStore();
  const [busy, setBusy] = useState(false);

  const persistSession = useCallback(async () => {
    if (!session?.accessToken || !session.userId) return;
    setBusy(true);
    try {
      await completeOnboarding(session.accessToken);
      const next = { ...session, needsOnboarding: false };
      setAuthSession(next);
      const stored = await loadStoredAuth();
      await saveAuthBundle({
        userId: next.userId,
        displayName: next.displayName,
        chatId: next.chatId,
        accessToken: next.accessToken || '',
        refreshToken: stored.refreshToken || '',
        circleId: next.circleId,
        email: next.email,
        isVerified: next.isVerified,
        requiresCompletion: next.requiresCompletion,
        needsOnboarding: false,
        avatarUrl: next.avatarUrl,
        gender: next.gender,
        country: next.country ?? stored.country ?? null,
      });
      onDone();
    } catch {
      /* auth completion failed — user can retry from settings */
    }
  }, [onDone, session]);

  return (
    <CircleIntroductionExperience
      onComplete={persistSession}
      onSkipAll={persistSession}
    />
  );
}
