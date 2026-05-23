import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRealtimeKitSelector } from '@cloudflare/realtimekit-react';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type ConnState = 'connected' | 'connecting' | 'reconnecting' | 'disconnected' | 'failed';

type MeetingConn = {
  meta?: { socketConnected?: boolean };
  self?: { roomJoined?: boolean };
};

type Props = {
  onRetry?: () => void;
};

export default function VoiceRoomConnectionBanner({ onRetry }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const meeting = useRealtimeKitSelector((m) => m) as MeetingConn | null;

  const state: ConnState = useMemo(() => {
    if (!meeting) return 'connecting';
    if (meeting.self?.roomJoined) return 'connected';
    if (meeting.meta?.socketConnected === false) return 'reconnecting';
    return 'connecting';
  }, [meeting]);

  if (state === 'connected') return null;

  const label =
    state === 'reconnecting'
      ? t('voice.connection.reconnecting')
      : state === 'disconnected' || state === 'failed'
        ? t('voice.connection.disconnected')
        : t('voice.connection.connecting');

  return (
    <View style={[styles.banner, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
      <ActivityIndicator size="small" color={theme.accent} />
      <Text style={[styles.text, { color: theme.text }]}>{label}</Text>
      {onRetry && (state === 'disconnected' || state === 'failed') ? (
        <Pressable onPress={onRetry} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.retry, { color: theme.accent }]}>{t('voice.connection.retry')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 6,
  },
  text: { flex: 1, fontSize: 13, fontWeight: '700' },
  retry: { fontSize: 13, fontWeight: '800' },
});
