import { useMemo } from 'react';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useAuthStore } from '../../hooks/useAuthStore';
import { useSavedCircleAccounts } from '../../hooks/useSavedCircleAccounts';
import type { SavedCircleAccount } from '../../lib/circleMultiAccount';

type Args = {
  displayName: string;
  avatarUrl?: string | null;
};

export function useProfileAccountRows({ displayName, avatarUrl }: Args) {
  const { t } = useAppUiLocale();
  const { session } = useAuthStore();
  const { accounts, refresh } = useSavedCircleAccounts();
  const activeUserId = session?.userId ?? null;

  const accountRows = useMemo(() => {
    const byId = new Map<string, SavedCircleAccount>();
    for (const a of accounts) {
      byId.set(a.userId, a);
    }
    if (activeUserId && !byId.has(activeUserId) && session?.accessToken) {
      byId.set(activeUserId, {
        userId: activeUserId,
        displayName: displayName || session.displayName || t('nav.you'),
        chatId: session.chatId,
        accessToken: session.accessToken,
        refreshToken: '',
        avatarUrl: avatarUrl ?? session.avatarUrl ?? null,
        gender: (session.gender as 'male' | 'female' | 'other') ?? 'other',
        email: session.email ?? null,
        circleId: session.circleId ?? null,
        savedAt: Date.now(),
      });
    }
    return Array.from(byId.values()).sort((a, b) => {
      if (a.userId === activeUserId) return -1;
      if (b.userId === activeUserId) return 1;
      return (b.savedAt || 0) - (a.savedAt || 0);
    });
  }, [accounts, activeUserId, avatarUrl, displayName, session, t]);

  return { accountRows, activeUserId, refresh };
}
