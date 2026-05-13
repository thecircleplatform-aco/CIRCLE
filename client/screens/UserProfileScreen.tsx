import { ChevronLeft, MoreVertical } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UserProfileBody } from '../components/UserProfileBody';
import { UserProfileScreenCaptureGuard } from '../components/UserProfileScreenCaptureGuard';
import { ensureSession } from '../lib/circleSession';

export type UserProfileScreenProps = {
  targetUserId: string;
  darkMode?: boolean;
  onBack: () => void;
  onToggleTheme?: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  /** Start a 1:1 RealtimeKit call to this member; opens Home → Voice tab (worker + ring). */
  onInviteVoiceCall?: (ctx: { peerUserId: string; displayName: string; kind?: 'audio' | 'video' }) => void;
  onOpenAccountShare?: (userId: string) => void;
  onOpenReportUser?: (userId: string) => void;
  onOpenEditContact?: (userId: string) => void;
  onOpenNoteComposer?: (userId: string) => void;
};

/**
 * Full-screen member profile at `/user/:userId` (web) or in-app stack (native).
 */
export default function UserProfileScreen({
  targetUserId,
  darkMode = false,
  onBack,
  onToggleTheme,
  onOpenDirectMessage,
  onInviteVoiceCall,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
  onOpenNoteComposer,
}: UserProfileScreenProps) {
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const overflowMenuOpenRef = useRef<(() => void) | null>(null);
  /** Align with shell `theme.bg` / Drops feed in dark mode (no slate slab above black feed). */
  const bg = darkMode ? '#000000' : '#f5f5f5';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';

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
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]} edges={['top', 'left', 'right']}>
      <UserProfileScreenCaptureGuard variant="stack" />
      <View style={[styles.header, { borderBottomColor: darkMode ? 'rgba(148,163,184,0.15)' : 'rgba(0,0,0,0.06)' }]}>
        <Pressable
          onPress={onBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
        >
          <ChevronLeft color={text} size={28} strokeWidth={2.2} />
        </Pressable>
        <View style={styles.headerCenter} />
        <Pressable
          onPress={() => overflowMenuOpenRef.current?.()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="More options"
          style={({ pressed }) => [styles.headerIconBtn, pressed && { opacity: 0.7 }]}
        >
          <MoreVertical color={text} size={22} strokeWidth={2.2} />
        </Pressable>
      </View>

      <UserProfileBody
        sessionUserId={sessionUserId}
        targetUserId={targetUserId}
        darkMode={darkMode}
        overflowMenuOpenRef={overflowMenuOpenRef}
        onToggleTheme={onToggleTheme}
        onOpenDirectMessage={onOpenDirectMessage}
        onInviteVoiceCall={onInviteVoiceCall}
        onOpenAccountShare={onOpenAccountShare}
        onOpenReportUser={onOpenReportUser}
        onOpenEditContact={onOpenEditContact}
        onOpenNoteComposer={onOpenNoteComposer}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  headerCenter: {
    flex: 1,
  },
  headerIconBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
});
