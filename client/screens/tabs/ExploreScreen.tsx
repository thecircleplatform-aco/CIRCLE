import React, { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { ScreenProfiler } from '../../components/dev/ScreenProfiler';
import DiscoverUsersScreen from '../../components/chats/DiscoverUsersScreen';
import { ensureSession } from '../../lib/circleSession';

type Props = {
  webPathname?: string;
  isTabActive?: boolean;
  onOpenCircle: (circleId: string) => void;
  onOpenCircleInfo?: (circleSlug: string, preview?: import('../../lib/circleInfoPreview').CircleInfoPreview) => void;
  onOpenCreatorStudio?: () => void;
  onOpenUserProfile?: (userId: string) => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
};

/** Premium Explore hub — single layout for People + Circles (no legacy mart screen). */
export default function ExploreScreen({
  isTabActive = true,
  onOpenCircle,
  onOpenCircleInfo,
  onOpenUserProfile,
  onOpenDirectMessage,
}: Props) {
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void ensureSession().then((s) => {
      if (alive) setUserId(s.userId);
    });
    return () => {
      alive = false;
    };
  }, []);

  const openDm = (peerUserId: string) => {
    if (onOpenDirectMessage) {
      onOpenDirectMessage(peerUserId);
      return;
    }
    onOpenCircle(`dm:${peerUserId}`);
  };

  const body = (
      <DiscoverUsersScreen
        variant="tab"
        userId={userId}
        isTabActive={isTabActive}
        onOpenedDm={openDm}
        onOpenUserProfile={onOpenUserProfile}
        onOpenCircle={onOpenCircle}
        onOpenCircleInfo={onOpenCircleInfo}
      />
  );

  if (__DEV__ && Platform.OS === 'android') {
    return body;
  }
  return <ScreenProfiler id="Explore">{body}</ScreenProfiler>;
}
