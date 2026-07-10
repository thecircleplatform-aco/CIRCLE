import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { WifiOff } from 'lucide-react-native';

import { useShellTheme } from '../contexts/ShellThemeContext';
import { isOfflineSnapshot, useNetworkSnapshot } from '../lib/circleNetwork';
import { useMessageOutboxStore } from '../lib/messageOutbox';

export function OfflineBanner() {
  const { theme } = useShellTheme();
  const net = useNetworkSnapshot();
  const pendingCount = useMessageOutboxStore((s) => s.items.length);
  const offline = isOfflineSnapshot(net);

  if (!offline && pendingCount <= 0) return null;

  const label = offline
    ? pendingCount > 0
      ? `Offline · ${pendingCount} message${pendingCount === 1 ? '' : 's'} queued`
      : 'You are offline · showing saved data where available'
    : `${pendingCount} message${pendingCount === 1 ? '' : 's'} waiting to send`;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: offline ? theme.warningBg ?? '#3d2e00' : theme.accentMuted ?? '#1a2a3a',
          borderBottomColor: theme.border,
        },
      ]}
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      <WifiOff size={14} color={theme.warning ?? '#f5c542'} strokeWidth={2.2} />
      <Text style={[styles.text, { color: theme.text }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'web' ? 6 : 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
});
