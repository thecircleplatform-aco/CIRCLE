import { Mic, Video } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '@/contexts/AppUiLocaleContext';
import { useShellTheme } from '@/contexts/ShellThemeContext';
import type { LiveVoiceRoom } from '@/lib/circleSpacesApi';

import { useCircleLiveRoomContext } from '../context/CircleLiveRoomContext';

type Props = {
  circleId: string;
  circleTitle?: string;
  isMember?: boolean;
};

export function CircleLiveRoomPanel({ circleId, circleTitle, isMember = true }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const {
    beginVoiceRoom,
    beginVideoRoom,
    joinAndEnterCall,
    fetchLiveRoomsForCircle,
    startBusy,
    busyRoomId,
    voiceWorkerReady,
  } = useCircleLiveRoomContext();

  const [liveRooms, setLiveRooms] = useState<LiveVoiceRoom[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!circleId?.trim()) {
      setLiveRooms([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const rows = await fetchLiveRoomsForCircle(circleId);
      setLiveRooms(rows);
    } catch {
      setLiveRooms([]);
    } finally {
      setLoading(false);
    }
  }, [circleId, fetchLiveRoomsForCircle]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!isMember) return null;

  const voiceRoom = liveRooms.find((r) => r.kind !== 'video');
  const videoRoom = liveRooms.find((r) => r.kind === 'video');

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: theme.textSecondary }]}>{t('circle.live.title')}</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
        {!voiceWorkerReady ? (
          <Text style={[styles.hint, { color: theme.textMuted }]}>{t('circle.live.workerHint')}</Text>
        ) : null}
        {loading ? (
          <ActivityIndicator color={theme.textMuted} style={{ marginVertical: 8 }} />
        ) : (
          <>
            {voiceRoom ? (
              <Pressable
                onPress={() => void joinAndEnterCall(voiceRoom)}
                disabled={startBusy || Boolean(busyRoomId)}
                style={[styles.joinRow, { borderColor: theme.borderSubtle }]}
              >
                <Mic size={18} color={theme.accent} strokeWidth={2.1} />
                <View style={styles.joinText}>
                  <Text style={[styles.joinTitle, { color: theme.text }]}>{t('circle.live.joinVoice')}</Text>
                  <Text style={[styles.joinSub, { color: theme.textMuted }]}>
                    {voiceRoom.participantCount} {t('circle.live.participants')}
                  </Text>
                </View>
              </Pressable>
            ) : null}
            {videoRoom ? (
              <Pressable
                onPress={() => void joinAndEnterCall(videoRoom)}
                disabled={startBusy || Boolean(busyRoomId)}
                style={[styles.joinRow, { borderColor: theme.borderSubtle }]}
              >
                <Video size={18} color={theme.accent} strokeWidth={2.1} />
                <View style={styles.joinText}>
                  <Text style={[styles.joinTitle, { color: theme.text }]}>{t('circle.live.joinVideo')}</Text>
                  <Text style={[styles.joinSub, { color: theme.textMuted }]}>
                    {videoRoom.participantCount} {t('circle.live.participants')}
                  </Text>
                </View>
              </Pressable>
            ) : null}
          </>
        )}
        <View style={styles.actions}>
          <Pressable
            onPress={() => void beginVoiceRoom(circleId, circleTitle || 'Voice room')}
            disabled={startBusy}
            style={[styles.btn, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}
          >
            {startBusy ? (
              <ActivityIndicator color={theme.accent} size="small" />
            ) : (
              <>
                <Mic size={16} color={theme.accent} strokeWidth={2.1} />
                <Text style={[styles.btnText, { color: theme.accent }]}>{t('circle.live.startVoice')}</Text>
              </>
            )}
          </Pressable>
          <Pressable
            onPress={() => void beginVideoRoom(circleId, circleTitle || 'Video room')}
            disabled={startBusy}
            style={[styles.btn, { backgroundColor: theme.inputBg, borderColor: theme.border }]}
          >
            <Video size={16} color={theme.text} strokeWidth={2.1} />
            <Text style={[styles.btnText, { color: theme.text }]}>{t('circle.live.startVideo')}</Text>
          </Pressable>
        </View>
        {!loading && !voiceRoom && !videoRoom ? (
          <Pressable onPress={() => void refresh()} style={styles.refreshLink}>
            <Text style={{ color: theme.textMuted, fontSize: 12 }}>{t('circle.live.refresh')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  title: { fontSize: 13, fontWeight: '700', marginBottom: 8, letterSpacing: 0.3 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 14, gap: 10 },
  hint: { fontSize: 12, lineHeight: 17 },
  joinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  joinText: { flex: 1, minWidth: 0 },
  joinTitle: { fontSize: 15, fontWeight: '600' },
  joinSub: { fontSize: 12, marginTop: 2 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnText: { fontSize: 13, fontWeight: '600' },
  refreshLink: { alignSelf: 'flex-start' },
});
