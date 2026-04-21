/**
 * Cloudflare RealtimeKit — **voice + video** on Expo web (browser WebRTC).
 *
 * Env: `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` (same as native).
 * RealtimeKit **preset** in Cloudflare must allow camera + microphone.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitMeeting,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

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

function HtmlVideo({
  track,
  mirror,
}: {
  track: MediaStreamTrack | null | undefined;
  mirror?: boolean;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!track) {
      el.srcObject = null;
      return;
    }
    const ms = new MediaStream([track]);
    el.srcObject = ms;
    void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  if (!track) return null;
  return React.createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      transform: mirror ? 'scaleX(-1)' : undefined,
      backgroundColor: '#0f172a',
    },
  });
}

function VideoTile({
  track,
  label,
  mirror,
}: {
  track: MediaStreamTrack | null | undefined;
  label: string;
  mirror?: boolean;
}) {
  if (!track) return null;
  return (
    <View style={styles.videoTile}>
      <HtmlVideo track={track} mirror={mirror} />
      <View style={styles.videoLabelWrap}>
        <Text style={styles.videoLabel} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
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

  const toggleMute = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio?.();
      } else {
        await meeting.self.enableAudio?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom web] toggle mute', e);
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
      console.warn('[VoiceRoom web] toggle video', e);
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

  const showSelfVideo = Boolean(meeting.self.videoEnabled && meeting.self.videoTrack);

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Voice and video</Text>
      <Text style={styles.sub}>{others.length + 1} connected</Text>

      <View style={styles.videoRow}>
        {showSelfVideo ? <VideoTile track={meeting.self.videoTrack} label="You" mirror /> : null}
        {others.map((p, i) =>
          p.videoEnabled && p.videoTrack ? (
            <VideoTile key={p.id ?? p.name ?? `pv-${i}`} track={p.videoTrack} label={(p.name || '?').slice(0, 18)} />
          ) : null
        )}
      </View>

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
  const [meeting, initClient] = useRealtimeKitClient({ resetOnLeave: true });

  useEffect(() => {
    void initClient({
      authToken,
      defaults: {
        audio: true,
        video: true,
      },
    });
  }, [authToken, initClient]);

  return (
    <RealtimeKitProvider
      value={meeting}
      fallback={
        <View style={styles.center}>
          <ActivityIndicator color="#a5b4fc" />
          <Text style={styles.hint}>Preparing camera and mic…</Text>
        </View>
      }
    >
      {meeting ? <VoiceRoomChrome onLeave={onLeave} /> : null}
    </RealtimeKitProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 20, backgroundColor: '#020617' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: '#020617' },
  title: { fontSize: 22, fontWeight: '800', color: '#f8fafc' },
  sub: { marginTop: 6, fontSize: 14, color: '#94a3b8', marginBottom: 12 },
  hint: { marginTop: 12, color: '#94a3b8', textAlign: 'center', fontSize: 14 },
  videoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingVertical: 8,
    marginBottom: 12,
  },
  videoTile: {
    width: 160,
    height: 120,
    borderRadius: 12,
    overflow: 'hidden',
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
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
