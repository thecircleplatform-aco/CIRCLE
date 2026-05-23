import { useCallback, useState } from 'react';

import { toggleDiscoverUserCircle } from '../lib/discoverUserCircle';
import { waveDiscoverUserApi } from '../lib/discoverUserWaveApi';
import { openDmApi, type DiscoverableDmUser } from '../lib/circleSpacesApi';
import { setDmComposerPrefill } from './useNavigationStore';

const WAVE_PREFILL = '👋';

type Options = {
  userId: string | null;
  onOpenedDm: (peerUserId: string) => void;
  onUsersPatch?: (patch: (users: DiscoverableDmUser[]) => DiscoverableDmUser[]) => void;
};

export function useDiscoverUserRowActions({ userId, onOpenedDm, onUsersPatch }: Options) {
  const [followOverrides, setFollowOverrides] = useState<Record<string, boolean>>({});
  const [openingPeerId, setOpeningPeerId] = useState<string | null>(null);
  const [wavingPeerId, setWavingPeerId] = useState<string | null>(null);
  const [circlingPeerId, setCirclingPeerId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isFollowing = useCallback(
    (user: DiscoverableDmUser) => {
      if (Object.prototype.hasOwnProperty.call(followOverrides, user.peerUserId)) {
        return followOverrides[user.peerUserId];
      }
      return Boolean(user.isFollowing);
    },
    [followOverrides]
  );

  const applyFollowing = useCallback(
    (peerUserId: string, next: boolean) => {
      setFollowOverrides((prev) => ({ ...prev, [peerUserId]: next }));
      onUsersPatch?.((rows) =>
        rows.map((u) => (u.peerUserId === peerUserId ? { ...u, isFollowing: next } : u))
      );
    },
    [onUsersPatch]
  );

  const openMessage = useCallback(
    async (peerUserId: string) => {
      if (!userId) return;
      setOpeningPeerId(peerUserId);
      setActionError(null);
      try {
        await openDmApi(userId, peerUserId);
        onOpenedDm(peerUserId);
      } catch (e) {
        setActionError(e instanceof Error ? e.message : String(e));
      } finally {
        setOpeningPeerId(null);
      }
    },
    [onOpenedDm, userId]
  );

  const openWave = useCallback(
    async (peerUserId: string) => {
      if (!userId) return;
      setWavingPeerId(peerUserId);
      setActionError(null);
      try {
        try {
          const out = await waveDiscoverUserApi(userId, peerUserId);
          if (out.messageSent || out.rateLimited) {
            onOpenedDm(peerUserId);
            return;
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          if (!msg.includes('404') && !msg.includes('HTTP 404')) {
            throw e;
          }
        }
        await openDmApi(userId, peerUserId);
        setDmComposerPrefill(peerUserId, WAVE_PREFILL);
        onOpenedDm(peerUserId);
      } catch (e) {
        setActionError(e instanceof Error ? e.message : String(e));
      } finally {
        setWavingPeerId(null);
      }
    },
    [onOpenedDm, userId]
  );

  const toggleCircle = useCallback(
    async (user: DiscoverableDmUser) => {
      if (!userId) return;
      const peerUserId = user.peerUserId;
      const was = isFollowing(user);
      const optimistic = !was;
      applyFollowing(peerUserId, optimistic);
      setCirclingPeerId(peerUserId);
      setActionError(null);
      try {
        const next = await toggleDiscoverUserCircle(userId, peerUserId, was);
        applyFollowing(peerUserId, next);
      } catch (e) {
        applyFollowing(peerUserId, was);
        setActionError(e instanceof Error ? e.message : String(e));
      } finally {
        setCirclingPeerId(null);
      }
    },
    [applyFollowing, isFollowing, userId]
  );

  return {
    isFollowing,
    openingPeerId,
    wavingPeerId,
    circlingPeerId,
    actionError,
    setActionError,
    openMessage,
    openWave,
    toggleCircle,
  };
}
