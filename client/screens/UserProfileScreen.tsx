import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UserProfileBody } from '../components/UserProfileBody';
import { UserProfileScreenCaptureGuard } from '../components/UserProfileScreenCaptureGuard';
import type { PublicUserProfile } from '../lib/circleSpacesApi';
import { ensureSession } from '../lib/circleSession';
import { getProfileCinematicUi } from '../lib/profileModalTheme';

export type UserProfileScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  initialProfile?: PublicUserProfile | null;
  onBack: () => void;
  onToggleTheme?: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  /** Start a 1:1 RealtimeKit call to this member; opens Home → Voice tab (worker + ring). */
  onInviteVoiceCall?: (ctx: { peerUserId: string; displayName: string; kind?: 'audio' | 'video' }) => void;
  onOpenAccountShare?: (userId: string) => void;
  onOpenReportUser?: (targetUserId: string) => void;
  onOpenEditContact?: (targetUserId: string) => void;
  onCreateNote?: () => void;
  onOpenFriendsNotesFeed?: () => void;
};

/**
 * Full-screen member profile — same cinematic UI as {@link UserProfileModal}, without nesting
 * inside the tab shell (so Circles / bottom nav do not show through).
 */
export default function UserProfileScreen({
  targetUserId,
  darkMode = false,
  initialProfile = null,
  onBack,
  onToggleTheme,
  onOpenDirectMessage,
  onInviteVoiceCall,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
  onCreateNote,
  onOpenFriendsNotesFeed,
}: UserProfileScreenProps) {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const pageBg = getProfileCinematicUi(darkMode).pageBg;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await ensureSession();
        if (!cancelled) setSessionUserId(s.userId);
      } catch {
        if (!cancelled) setSessionUserId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom', 'left', 'right']}>
      <UserProfileScreenCaptureGuard variant="modal" />
      <View style={styles.body}>
        <UserProfileBody
          sessionUserId={sessionUserId}
          targetUserId={targetUserId}
          darkMode={darkMode}
          variant="modal"
          initialProfile={initialProfile}
          onToggleTheme={onToggleTheme}
          onModalClose={onBack}
          onOpenDirectMessage={onOpenDirectMessage}
          onAfterOpenDm={onBack}
          onInviteVoiceCall={onInviteVoiceCall}
          onOpenAccountShare={onOpenAccountShare}
          onOpenReportUser={onOpenReportUser}
          onOpenEditContact={onOpenEditContact}
          onCreateNote={onCreateNote}
          onOpenFriendsNotesFeed={onOpenFriendsNotesFeed}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  body: {
    flex: 1,
    minHeight: 0,
  },
});
