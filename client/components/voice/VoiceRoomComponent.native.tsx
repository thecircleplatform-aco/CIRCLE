/**
 * RealtimeKit room (Cloudflare) — **audio + video** over WebRTC SFU.
 *
 * Native: `cd client && npx expo install @cloudflare/realtimekit-react-native @cloudflare/react-native-webrtc`
 * Rebuild dev client (`npx expo run:android` / `run:ios`).
 *
 * Env: `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` → Worker origin (see `app.config.js` `extra.realtimeVoiceWorkerUrl`).
 * Cloudflare RealtimeKit **preset** must allow camera + mic (not audio-only); name matches Worker `REALTIMEKIT_PRESET_NAME`.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MediaStream, type MediaStreamTrack, RTCView } from '@cloudflare/react-native-webrtc';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitMeeting,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react-native';

import type { VoiceRoomComponentProps } from './VoiceRoomTypes';

export type { VoiceRoomComponentProps } from './VoiceRoomTypes';

type MeetingLike = {
  joinRoom: () => Promise<void>;
  leaveRoom: () => Promise<void>;
  self: {
    roomJoined: boolean;
    audioEnabled?: boolean;
    videoEnabled?: boolean;
    disableAudio?: () => Promise<void> | void;
    enableAudio?: () => Promise<void> | void;
    disableVideo?: () => Promise<void> | void;
    enableVideo?: () => Promise<void> | void;
    videoTrack?: MediaStreamTrack;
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
  videoEnabled?: boolean;
  videoTrack?: MediaStreamTrack;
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

function useStreamUrl(track: MediaStreamTrack | null | undefined, enabled: boolean): string | null {
  return useMemo(() => {
    if (!enabled || !track) return null;
    try {
      return new MediaStream([track]).toURL();
    } catch {
      return null;
    }
  }, [track, enabled]);
}

function VideoTile({
  streamUrl,
  label,
  mirror,
}: {
  streamUrl: string | null;
  label: string;
  mirror?: boolean;
}) {
  if (!streamUrl) return null;
  return (
    <View style={styles.videoTile}>
      <RTCView streamURL={streamUrl} objectFit="cover" mirror={Boolean(mirror)} style={StyleSheet.absoluteFillObject} />
      <View style={styles.videoLabelWrap}>
        <Text style={styles.videoLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function RemoteParticipantVideo({ participant }: { participant: ParticipantLike }) {
  const url = useStreamUrl(participant.videoTrack, Boolean(participant.videoEnabled));
  return <VideoTile streamUrl={url} label={(participant.name || '?').slice(0, 18)} />;
}

function VoiceRoomChrome({ onLeave }: { onLeave: () => void }) {
  const { meeting: meetingUnknown } = useRealtimeKitMeeting();
  const meeting = meetingUnknown as unknown as MeetingLike | null;
  const roomJoined = useRealtimeKitSelector((m) => (m as unknown as MeetingLike).self.roomJoined);
  const joinedMap = useRealtimeKitSelector((m) => (m as unknown as MeetingLike).participants.joined);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  useEffect(() => {
    if (!meeting || roomJoined) return;
    void meeting.joinRoom();
  }, [meeting, roomJoined]);

  useEffect(() => {
    if (!meeting) return;
    const syncAudio = () => setMuted(!meeting.self.audioEnabled);
    const syncVideo = () => setCameraOff(!meeting.self.videoEnabled);
    meeting.self.on('audioUpdate', syncAudio);
    meeting.self.on('videoUpdate', syncVideo);
    syncAudio();
    syncVideo();
    return () => {
      meeting.self.off?.('audioUpdate', syncAudio);
      meeting.self.off?.('videoUpdate', syncVideo);
    };
  }, [meeting]);

  const others = useMemo(() => participantsToArray(joinedMap), [joinedMap]);

  const selfVideoUrl = useStreamUrl(meeting?.self.videoTrack, Boolean(meeting?.self.videoEnabled));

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

  const toggleVideo = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.videoEnabled) {
        await meeting.self.disableVideo?.();
      } else {
        await meeting.self.enableVideo?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom] toggle video', e);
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
        <Text style={styles.hint}>Connecting…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Voice and video</Text>
      <Text style={styles.sub}>{others.length + 1} connected</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.videoRow}>
        <VideoTile streamUrl={selfVideoUrl} label="You" mirror />
        {others.map((p, i) => (
          <RemoteParticipantVideo key={p.id ?? p.name ?? `pv-${i}`} participant={p} />
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatars}>
        <View style={[styles.avatar, styles.avatarSelf]}>
          <Text style={styles.avatarLetter}>You</Text>
          {muted ? <View style={styles.mutedBadge} /> : null}
          {cameraOff ? <View style={styles.camOffBadge} /> : null}
        </View>
        {others.map((p, i) => (
          <View key={p.id ?? p.name ?? `participant-${i}`} style={styles.avatar}>
            {p.picture ? (
              <Image source={{ uri: p.picture }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarLetter}>{(p.name || '?').slice(0, 2).toUpperCase()}</Text>
            )}
            {p.audioEnabled === false ? <View style={styles.mutedBadge} /> : null}
            {p.videoEnabled === false ? <View style={styles.camOffBadge} /> : null}
          </View>
        ))}
      </ScrollView>

      <View style={styles.actions}>
        <Pressable style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} onPress={() => void toggleMute()}>
          <Text style={styles.btnText}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
        <Pressable style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} onPress={() => void toggleVideo()}>
          <Text style={styles.btnText}>{cameraOff ? 'Camera on' : 'Camera off'}</Text>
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

export default function VoiceRoomComponent({ authToken, meetingId: _meetingId, onLeave }: VoiceRoomComponentProps) {
  void _meetingId;
  const [meeting, initMeeting] = useRealtimeKitClient();

  useEffect(() => {
    void initMeeting({
      authToken,
      defaults: {
        audio: true,
        video: true,
      },
    });
  }, [authToken, initMeeting]);

  if (!meeting) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#a5b4fc" />
        <Text style={styles.hint}>Preparing camera and mic…</Text>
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
  sub: { marginTop: 6, fontSize: 14, color: '#94a3b8', marginBottom: 12 },
  hint: { marginTop: 12, color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  videoRow: { gap: 10, paddingVertical: 8, alignItems: 'center', marginBottom: 8 },
  videoTile: {
    width: 120,
    height: 160,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: '#334155',
  },
  videoLabelWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 4,
    paddingHorizontal: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  videoLabel: { color: '#e2e8f0', fontSize: 11, fontWeight: '700' },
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
  camOffBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#64748b',
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  btn: {
    flexGrow: 1,
    minWidth: 96,
    backgroundColor: '#4f46e5',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnDanger: { backgroundColor: '#b91c1c' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
});
