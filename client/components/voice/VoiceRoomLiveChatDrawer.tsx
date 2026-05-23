import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { voiceRoomChromeLabels } from './voiceRoomChromeLabels';
import VoiceRoomLiveChat from './VoiceRoomLiveChat';

type Props = {
  signalingRoomId: string;
  inviteLocaleZh?: boolean;
  /** Start collapsed so RealtimeKit in-call UI stays primary (Zoom-like). */
  defaultExpanded?: boolean;
};

/**
 * Circle Socket.IO live chat — separate from RealtimeKit preset in-call chat.
 * Collapsed by default to avoid duplicating the RTK chat panel.
 */
export default function VoiceRoomLiveChatDrawer({
  signalingRoomId,
  inviteLocaleZh,
  defaultExpanded = false,
}: Props) {
  const { theme } = useShellTheme();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const labels = voiceRoomChromeLabels(inviteLocaleZh);

  return (
    <View style={[styles.wrap, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={({ pressed }) => [styles.header, pressed && styles.pressed]}
      >
        <Text style={[styles.headerTitle, { color: theme.roomsTitle }]}>{labels.liveChat}</Text>
        <View style={styles.headerRight}>
          <Text style={[styles.headerAction, { color: theme.textSecondary }]}>
            {expanded ? labels.hideLiveChat : labels.showLiveChat}
          </Text>
          {expanded ? (
            <ChevronDown size={18} color={theme.textSecondary} strokeWidth={2.2} />
          ) : (
            <ChevronUp size={18} color={theme.textSecondary} strokeWidth={2.2} />
          )}
        </View>
      </Pressable>
      {expanded ? (
        <View style={styles.body}>
          <VoiceRoomLiveChat signalingRoomId={signalingRoomId} inviteLocaleZh={inviteLocaleZh} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexShrink: 0,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerAction: {
    fontSize: 12,
    fontWeight: '600',
  },
  body: {
    minHeight: 140,
    maxHeight: 220,
    paddingBottom: 4,
  },
  pressed: { opacity: 0.85 },
});
