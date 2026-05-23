import React from 'react';
import { ChevronLeft, Link2, PhoneOff, Share2 } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { VoiceRoomChromeLabels } from './voiceRoomChromeLabels';

type Props = {
  mode: 'voice' | 'video';
  labels: VoiceRoomChromeLabels;
  onLeave: () => void;
  onCopyInvite: () => void;
  onShareInvite: () => void;
  canModerate: boolean;
  onEndRoom?: () => void;
  endingRoom?: boolean;
};

export default function VoiceRoomTopBar({
  mode,
  labels,
  onLeave,
  onCopyInvite,
  onShareInvite,
  canModerate,
  onEndRoom,
  endingRoom = false,
}: Props) {
  const { theme } = useShellTheme();
  const iconPrimary = theme.roomsTitle;

  return (
    <View style={[styles.topBar, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels.leave}
        onPress={onLeave}
        hitSlop={8}
        style={({ pressed }) => [
          styles.topBtn,
          { backgroundColor: theme.surface2, borderColor: theme.border },
          pressed && styles.pressed,
        ]}
      >
        <ChevronLeft size={18} color={iconPrimary} strokeWidth={2.4} />
      </Pressable>
      <Text style={[styles.topTitle, { color: theme.roomsTitle }]} numberOfLines={1}>
        {mode === 'video' ? labels.video : labels.voice}
      </Text>
      <View style={{ flex: 1 }} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels.copy}
        onPress={onCopyInvite}
        hitSlop={8}
        style={({ pressed }) => [
          styles.topBtn,
          { backgroundColor: theme.surface2, borderColor: theme.border },
          pressed && styles.pressed,
        ]}
      >
        <Link2 size={16} color={theme.textSecondary} strokeWidth={2.4} />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels.share}
        onPress={onShareInvite}
        hitSlop={8}
        style={({ pressed }) => [
          styles.topBtn,
          { backgroundColor: theme.surface2, borderColor: theme.border },
          pressed && styles.pressed,
        ]}
      >
        <Share2 size={16} color={theme.textSecondary} strokeWidth={2.4} />
      </Pressable>
      {canModerate && onEndRoom ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labels.endRoom}
          onPress={onEndRoom}
          disabled={endingRoom}
          hitSlop={8}
          style={({ pressed }) => [
            styles.topEndBtn,
            endingRoom && { opacity: 0.55 },
            pressed && styles.pressed,
          ]}
        >
          <PhoneOff size={14} color="#ffffff" strokeWidth={2.5} />
          <Text style={styles.topEndBtnText}>{labels.endRoom}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  topTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginLeft: 2,
  },
  topBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topEndBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#dc2626',
  },
  topEndBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
  },
  pressed: { opacity: 0.82 },
});
