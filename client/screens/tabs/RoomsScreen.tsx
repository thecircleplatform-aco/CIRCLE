import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  fetchActiveVoiceRoomsApi,
  joinVoiceRoomApi,
  leaveVoiceRoomApi,
  startVoiceRoomApi,
  type LiveVoiceRoom,
} from '../../lib/circleSpacesApi';
import { ensureSession, setMemoryAccessToken } from '../../lib/circleSession';
import {
  joinVoiceSignalingRoom,
  leaveVoiceSignalingRoom,
  subscribeVoicePresence,
} from '../../lib/voiceRoomSignaling';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  /** Opens the circle’s text chat (not the voice call UI). */
  onOpenCircleChat?: (targetId: string) => void;
};

async function syncVoiceSignalingForRooms(
  userId: string,
  accessToken: string | null | undefined,
  list: LiveVoiceRoom[]
) {
  for (const r of list) {
    if (!r.joinedByMe) continue;
    try {
      await joinVoiceSignalingRoom(userId, r.roomId, accessToken);
    } catch (e) {
      console.warn('[voice rooms] signaling join', e);
    }
  }
}

export default function RoomsScreen({ onOpenCircleChat }: Props) {
  const { theme } = useShellTheme();
  const pulse = useRef(new Animated.Value(0.55)).current;
  const [rooms, setRooms] = useState<LiveVoiceRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  /** Live peers in Socket.IO `/voice` room (signaling), keyed by `roomId`. */
  const [liveByRoom, setLiveByRoom] = useState<Record<string, number>>({});

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const load = useCallback(async () => {
    const s = await ensureSession();
    setMemoryAccessToken(s.accessToken ?? null);
    const next = await fetchActiveVoiceRoomsApi(s.userId, {
      limit: 20,
    });
    setRooms(next);
    await syncVoiceSignalingForRooms(s.userId, s.accessToken ?? null, next);
  }, []);

  const startRoom = useCallback(async () => {
    setStartBusy(true);
    setError(null);
    try {
      const s = await ensureSession();
      setMemoryAccessToken(s.accessToken ?? null);
      const created = await startVoiceRoomApi(s.userId, 'main');
      await load();
      try {
        await joinVoiceSignalingRoom(s.userId, created.roomId, s.accessToken ?? null);
      } catch (e) {
        console.warn('[voice rooms] signaling after start', e);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStartBusy(false);
    }
  }, [load]);

  const toggleJoin = useCallback(
    async (room: LiveVoiceRoom) => {
      setBusyRoomId(room.roomId);
      setError(null);
      try {
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        if (room.joinedByMe) {
          await leaveVoiceSignalingRoom(s.userId, room.roomId);
          await leaveVoiceRoomApi(s.userId, room.roomId);
        } else {
          await joinVoiceRoomApi(s.userId, room.roomId);
          try {
            await joinVoiceSignalingRoom(s.userId, room.roomId, s.accessToken ?? null);
          } catch (e) {
            console.warn('[voice rooms] signaling join', e);
          }
        }
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusyRoomId(null);
      }
    },
    [load]
  );

  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setMemoryAccessToken(s.accessToken ?? null);
        off = subscribeVoicePresence(
          s.userId,
          (p) => {
            const n = Array.isArray(p.participants) ? p.participants.length : 0;
            setLiveByRoom((prev) => ({ ...prev, [p.roomId]: n }));
          },
          s.accessToken ?? null
        );
      } catch {
        /* */
      }
    })();
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setError(null);
      try {
        await load();
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={[styles.title, { color: theme.roomsTitle }]}>Voice calls</Text>
      <Text style={[styles.sub, { color: theme.roomsSub }]}>
        Live group calls in your circles. Join adds you to the call roster and connects you to live call
        signaling (separate from text chat).
      </Text>
      {error ? (
        <View
          style={[
            styles.errorBox,
            { borderColor: theme.roomsErrorBorder, backgroundColor: theme.roomsErrorBg },
          ]}
        >
          <Text style={[styles.errorText, { color: theme.roomsErrorText }]}>{error}</Text>
        </View>
      ) : null}
      {!error ? (
        <View
          style={[
            styles.hero,
            { borderColor: theme.roomsHeroBorder, backgroundColor: theme.roomsHeroBg },
          ]}
        >
          <View style={[styles.heroDotWrap, { backgroundColor: theme.accentSoft }]}>
            <Animated.View style={[styles.heroDot, { opacity: pulse, backgroundColor: theme.accent }]} />
          </View>
          <Text style={[styles.heroText, { color: theme.roomsHeroText }]}>{rooms.length} rooms live now</Text>
        </View>
      ) : null}
      <Pressable
        style={({ pressed }) => [
          styles.startBtn,
          { backgroundColor: theme.accent },
          (pressed || startBusy) && { opacity: 0.88 },
        ]}
        onPress={() => void startRoom()}
        disabled={startBusy}
      >
        <Text style={[styles.startBtnText, { color: theme.accentFg }]}>
          {startBusy ? 'Starting…' : 'Start Voice Room'}
        </Text>
      </Pressable>
      {!error && rooms.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg },
          ]}
        >
          <Text style={[styles.emptyTitle, { color: theme.roomsEmptyTitle }]}>No active voice calls right now</Text>
          <Text style={[styles.muted, { color: theme.roomsMuted }]}>Start one and others can join instantly.</Text>
        </View>
      ) : null}
      {rooms.map((room) => (
        <View
          key={room.roomId}
          style={[styles.card, { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg }]}
        >
          <View style={styles.cardTop}>
            <View
              style={[
                styles.livePill,
                { backgroundColor: theme.accentSoft, borderColor: theme.roomsHeroBorder },
              ]}
            >
              <Animated.View style={[styles.liveDot, { opacity: pulse, backgroundColor: theme.accent }]} />
              <Text style={[styles.liveText, { color: theme.roomsLiveText }]}>LIVE</Text>
            </View>
            <Text style={[styles.listeners, { color: theme.roomsListeners }]}>
              {room.participantCount} in roster
              {liveByRoom[room.roomId] != null ? ` · ${liveByRoom[room.roomId]} live` : ''}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.roomsCardTitle }]}>{room.circleTitle}</Text>
          <Text style={[styles.cardSub, { color: theme.roomsCardSub }]}>{room.title}</Text>
          <View style={styles.cardActions}>
            <Pressable
              style={({ pressed }) => [
                styles.joinBtn,
                { backgroundColor: room.joinedByMe ? '#7c2d12' : theme.accent },
                (pressed || busyRoomId === room.roomId) && { opacity: 0.88 },
              ]}
              onPress={() => void toggleJoin(room)}
              disabled={busyRoomId === room.roomId}
            >
              <Text style={[styles.joinBtnText, { color: theme.accentFg }]}>
                {busyRoomId === room.roomId ? 'Please wait…' : room.joinedByMe ? 'Leave Call' : 'Join Call'}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.chatBtn,
                { borderColor: theme.roomsChatBtnBorder },
                pressed && { opacity: 0.82 },
              ]}
              onPress={() => onOpenCircleChat?.(room.slug || room.circleId)}
            >
              <Text style={[styles.chatBtnText, { color: theme.roomsChatBtnText }]}>Circle chat</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 132, gap: 12 },
  title: { fontSize: 31, fontWeight: '900', letterSpacing: -0.5 },
  sub: { fontSize: 14, fontWeight: '500', marginBottom: 4, lineHeight: 20 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  heroDotWrap: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroDot: { width: 7, height: 7, borderRadius: 999 },
  heroText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.2 },
  startBtn: {
    borderRadius: 12,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  startBtnText: { fontWeight: '800', fontSize: 14 },
  muted: { fontWeight: '600' },
  errorBox: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { fontWeight: '700' },
  emptyCard: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  emptyTitle: { fontWeight: '800' },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  liveDot: { width: 7, height: 7, borderRadius: 999 },
  liveText: { fontWeight: '800', fontSize: 11 },
  listeners: { fontSize: 12, fontWeight: '700' },
  cardTitle: { fontWeight: '800', fontSize: 17, marginTop: 2 },
  cardSub: { marginTop: 2, fontWeight: '500' },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  joinBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: { fontWeight: '800', fontSize: 13 },
  chatBtn: {
    minWidth: 94,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  chatBtnText: { fontWeight: '700', fontSize: 12 },
});
