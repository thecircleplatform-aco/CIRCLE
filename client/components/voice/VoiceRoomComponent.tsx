/**
 * RealtimeKit voice room UI (audio-only SFU).
 *
 * Install (Expo dev client / native; WebRTC is not supported on Expo web):
 *   cd client && npx expo install @cloudflare/realtimekit-react-native @cloudflare/react-native-webrtc
 * Then rebuild native apps (`npx expo run:android` / `run:ios`).
 *
 * Env: `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` → deployed Worker origin (also mirrored in app.config `extra.realtimeVoiceWorkerUrl`).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitMeeting,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react-native';

type MeetingLike = {
  joinRoom: () => Promise<void>;
  leaveRoom: () => Promise<void>;
  self: {
    roomJoined: boolean;
    audioEnabled?: boolean;
    disableAudio?: () => Promise<void> | void;
    enableAudio?: () => Promise<void> | void;
    on: (ev: string, fn: (...args: unknown[]) => void) => void;
    off?: (ev: string, fn: (...args: unknown[]) => void) => void;
  };
  participants: {
    joined: {
      toArray?: () => ParticipantLike[];
      forEach?: (cb: (p: ParticipantLike) => void) => void;
    };
  };
};

type ParticipantLike = {
  id?: string;
  name?: string;
  picture?: string;
  audioEnabled?: boolean;
};

export type VoiceRoomComponentProps = {
  authToken: string;
  meetingId: string;
  onLeave: () => void;
};

function participantsToArray(joined: MeetingLike['participants']['joined'] | undefined): ParticipantLike[] {
  if (!joined) return [];
  if (typeof joined.toArray === 'function') return joined.toArray();
  const out: ParticipantLike[] = [];
  if (typeof joined.forEach === 'function') {
    joined.forEach((p) => out.push(p));
  }
  return out;
}

function VoiceRoomChrome({ onLeave }: { onLeave: () => void }) {
  const { meeting: meetingUnknown } = useRealtimeKitMeeting();
  const meeting = meetingUnknown as MeetingLike | null;
  const roomJoined = useRealtimeKitSelector((m) => (m as MeetingLike).self.roomJoined);
  const joinedMap = useRealtimeKitSelector((m) => (m as MeetingLike).participants.joined);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!meeting || roomJoined) return;
    void meeting.joinRoom();
  }, [meeting, roomJoined]);

  useEffect(() => {
    if (!meeting) return;
    const sync = () => setMuted(!meeting.self.audioEnabled);
    meeting.self.on('audioUpdate', sync);
    sync();
    return () => meeting.self.off?.('audioUpdate', sync);
  }, [meeting]);

  const others = useMemo(() => participantsToArray(joinedMap), [joinedMap]);

  const toggleMute = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio?.();
      } else {
        await meeting.self.enableAudio?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom] toggle mute', e);
    }
  }, [meeting]);

  const leave = useCallback(async () => {
    if (!meeting) return;
    try {
      await meeting.leaveRoom();
    } finally {
      onLeave();
    }
  }, [meeting, onLeave]);

  if (!meeting || !roomJoined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#a5b4fc" />
        <Text style={styles.hint}>Connecting to voice room…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Voice room</Text>
      <Text style={styles.sub}>{others.length + 1} connected</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatars}>
        <View style={[styles.avatar, styles.avatarSelf]}>
          <Text style={styles.avatarLetter}>You</Text>
          {muted ? <View style={styles.mutedBadge} /> : null}
        </View>
        {others.map((p, i) => (
          <View key={p.id ?? p.name ?? `participant-${i}`} style={styles.avatar}>
            {p.picture ? (
              <Image source={{ uri: p.picture }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarLetter}>{(p.name || '?').slice(0, 2).toUpperCase()}</Text>
            )}
            {p.audioEnabled === false ? <View style={styles.mutedBadge} /> : null}
          </View>
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Pressable style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} onPress={() => void toggleMute()}>
          <Text style={styles.btnText}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.btn, styles.btnDanger, pressed && { opacity: 0.85 }]}
          onPress={() => void leave()}
        >
          <Text style={styles.btnText}>Leave</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Initializes RealtimeKit with `authToken` from your Worker (`/createRoom` or `/joinRoom`), joins the SFU session,
 * publishes microphone audio (defaults.audio), subscribes to remote participants via the SDK, and renders controls.
 */
export default function VoiceRoomComponent({ authToken, meetingId: _meetingId, onLeave }: VoiceRoomComponentProps) {
  void _meetingId;
  const [meeting, initMeeting] = useRealtimeKitClient();

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void initMeeting({
      authToken,
      defaults: {
        audio: true,
        video: false,
      },
    });
  }, [authToken, initMeeting]);

  if (Platform.OS === 'web') {
    return (
      <View style={styles.center}>
        <Text style={styles.hint}>RealtimeKit voice requires iOS or Android (WebRTC).</Text>
        <Pressable style={styles.btn} onPress={onLeave}>
          <Text style={styles.btnText}>Close</Text>
        </Pressable>
      </View>
    );
  }

  if (!meeting) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#a5b4fc" />
        <Text style={styles.hint}>Preparing media…</Text>
      </View>
    );
  }

  return (
    <RealtimeKitProvider value={meeting}>
      <VoiceRoomChrome onLeave={onLeave} />
    </RealtimeKitProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 20, backgroundColor: '#020617' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#020617' },
  title: { fontSize: 22, fontWeight: '800', color: '#f8fafc' },
  sub: { marginTop: 6, fontSize: 14, color: '#94a3b8', marginBottom: 16 },
  hint: { marginTop: 12, color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  avatars: { gap: 12, paddingVertical: 8, alignItems: 'center' },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    overflow: 'hidden',
  },
  avatarSelf: { borderWidth: 2, borderColor: '#6366f1' },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  avatarLetter: { color: '#e2e8f0', fontWeight: '800', fontSize: 12 },
  mutedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ef4444',
  },
  actions: { flexDirection: 'row', gap: 12, marginTop: 24 },
  btn: {
    flex: 1,
    backgroundColor: '#4f46e5',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnDanger: { backgroundColor: '#b91c1c' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
