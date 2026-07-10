import { BlurView } from 'expo-blur';
import { Video, ResizeMode, type AVPlaybackStatus } from '@/lib/expoAv';
import { Check, Plus, Volume2, VolumeX, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  COMPOSER_VIDEO_MAX_MS,
  exportComposerVideoTrim,
  initialVideoEditState,
  openNativeComposerVideoStudio,
  type ComposerVideoBlurSpot,
  type ComposerVideoEditState,
} from '@/lib/composerVideoEditor';
import type { PickedVideo } from '@/lib/videoSend';
import { registerExpoVideo, unregisterExpoVideo } from '@/lib/safeExpoAudio';

type Props = {
  visible: boolean;
  picked: PickedVideo | null;
  darkMode?: boolean;
  onClose: () => void;
  onSave: (picked: PickedVideo) => void;
};

function formatMs(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function TrimTimeline({
  durationMs,
  startMs,
  endMs,
  onChange,
  accent,
  track,
  text,
}: {
  durationMs: number;
  startMs: number;
  endMs: number;
  onChange: (start: number, end: number) => void;
  accent: string;
  track: string;
  text: string;
}) {
  const { width } = useWindowDimensions();
  const barW = Math.min(width - 48, 420);
  const total = Math.max(1000, durationMs);

  const startX = (startMs / total) * barW;
  const endX = (endMs / total) * barW;

  const panStart = useRef(startMs);
  const panEnd = useRef(endMs);

  const clampRange = useCallback(
    (start: number, end: number) => {
      let s = Math.max(0, Math.min(start, total - 1000));
      let e = Math.max(s + 1000, Math.min(end, total));
      if (e - s > COMPOSER_VIDEO_MAX_MS) {
        e = s + COMPOSER_VIDEO_MAX_MS;
      }
      return { s, e };
    },
    [total]
  );

  const startHandle = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      panStart.current = startMs;
    },
    onPanResponderMove: (_, g) => {
      const delta = (g.dx / barW) * total;
      const { s, e } = clampRange(panStart.current + delta, endMs);
      onChange(s, e);
    },
  });

  const endHandle = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      panEnd.current = endMs;
    },
    onPanResponderMove: (_, g) => {
      const delta = (g.dx / barW) * total;
      const { s, e } = clampRange(startMs, panEnd.current + delta);
      onChange(s, e);
    },
  });

  return (
    <View style={styles.timelineWrap}>
      <Text style={[styles.timelineLabel, { color: text }]}>
        Trim · {formatMs(startMs)} – {formatMs(endMs)} ({formatMs(endMs - startMs)})
      </Text>
      <View style={[styles.timelineBar, { width: barW, backgroundColor: track }]}>
        <View
          style={[
            styles.timelineActive,
            { left: startX, width: Math.max(8, endX - startX), backgroundColor: accent },
          ]}
        />
        <View
          style={[styles.timelineHandle, { left: startX - 10, borderColor: accent }]}
          {...startHandle.panHandlers}
        />
        <View
          style={[styles.timelineHandle, { left: endX - 10, borderColor: accent }]}
          {...endHandle.panHandlers}
        />
      </View>
      {durationMs > COMPOSER_VIDEO_MAX_MS ? (
        <Text style={[styles.timelineHint, { color: text }]}>
          Clips over 60s must be trimmed. Drag handles to choose which part to send.
        </Text>
      ) : null}
    </View>
  );
}

export function ComposerVideoEditorModal({
  visible,
  picked,
  darkMode = false,
  onClose,
  onSave,
}: Props) {
  const insets = useSafeAreaInsets();
  const videoRef = useRef<Video | null>(null);
  const [durationMs, setDurationMs] = useState(0);
  const [edit, setEdit] = useState<ComposerVideoEditState>(() => initialVideoEditState(0));
  const [busy, setBusy] = useState(false);
  const [previewSize, setPreviewSize] = useState({ w: 1, h: 1 });

  const palette = useMemo(
    () =>
      darkMode
        ? {
            bg: '#0f172a',
            panel: '#1e293b',
            text: '#f8fafc',
            muted: '#94a3b8',
            accent: '#38bdf8',
            track: 'rgba(148,163,184,0.25)',
          }
        : {
            bg: '#f8fafc',
            panel: '#ffffff',
            text: '#0f172a',
            muted: '#64748b',
            accent: '#0284c7',
            track: 'rgba(100,116,139,0.2)',
          },
    [darkMode]
  );

  useEffect(() => {
    if (!visible || !picked) return;
    const d = Math.max(picked.durationMs, 1000);
    setDurationMs(d);
    setEdit(initialVideoEditState(d));
  }, [visible, picked]);

  useEffect(() => {
    if (!visible) return;
    return () => {
      if (videoRef.current) unregisterExpoVideo(videoRef.current);
    };
  }, [visible]);

  const onPlaybackUpdate = useCallback((status: AVPlaybackStatus) => {
    if (!status.isLoaded) return;
    if (status.durationMillis && status.durationMillis > 0) {
      setDurationMs(status.durationMillis);
      setEdit((prev) => {
        if (prev.trimEndMs > 0 && prev.trimEndMs <= status.durationMillis!) return prev;
        return initialVideoEditState(status.durationMillis!);
      });
    }
  }, []);

  const addBlurSpot = useCallback(() => {
    setEdit((prev) => ({
      ...prev,
      blurSpots: [...prev.blurSpots, { x: 0.5, y: 0.5, r: 0.18 }],
    }));
  }, []);

  const removeBlurSpot = useCallback((index: number) => {
    setEdit((prev) => ({
      ...prev,
      blurSpots: prev.blurSpots.filter((_, i) => i !== index),
    }));
  }, []);

  const openNativeStudio = useCallback(async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const out = await openNativeComposerVideoStudio(picked);
      if (out) onSave(out);
      onClose();
    } catch (e) {
      console.warn('[ComposerVideoEditor] native studio', e);
    } finally {
      setBusy(false);
    }
  }, [onClose, onSave, picked]);

  const applyEdits = useCallback(async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const out = await exportComposerVideoTrim(picked, edit);
      onSave(out);
      onClose();
    } catch (e) {
      console.warn('[ComposerVideoEditor] export', e);
      if (Platform.OS !== 'web') {
        await openNativeStudio();
        return;
      }
      onSave({
        ...picked,
        durationMs: Math.min(edit.trimEndMs - edit.trimStartMs, COMPOSER_VIDEO_MAX_MS),
      });
      onClose();
    } finally {
      setBusy(false);
    }
  }, [edit, onClose, onSave, openNativeStudio, picked]);

  if (!picked) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <X size={22} color={palette.text} />
          </Pressable>
          <Text style={[styles.title, { color: palette.text }]}>Edit video</Text>
          <Pressable
            onPress={() => void applyEdits()}
            disabled={busy}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Apply video edits"
          >
            {busy ? (
              <ActivityIndicator color={palette.accent} />
            ) : (
              <Check size={22} color={palette.accent} strokeWidth={2.6} />
            )}
          </Pressable>
        </View>

        <View
          style={styles.previewWrap}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setPreviewSize({ w: width, h: height });
          }}
        >
          <Video
            ref={(r) => {
              videoRef.current = r;
              if (r) registerExpoVideo(r);
            }}
            source={{ uri: picked.uri }}
            style={styles.previewVideo}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay
            isLooping
            isMuted={edit.muteAudio}
            onPlaybackStatusUpdate={onPlaybackUpdate}
          />
          {edit.blurSpots.map((spot, index) => (
            <BlurSpotOverlay
              key={`blur-${index}`}
              spot={spot}
              previewSize={previewSize}
              onRemove={() => removeBlurSpot(index)}
            />
          ))}
        </View>

        <View style={[styles.tools, { backgroundColor: palette.panel }]}>
          <TrimTimeline
            durationMs={durationMs || picked.durationMs}
            startMs={edit.trimStartMs}
            endMs={edit.trimEndMs}
            onChange={(start, end) => setEdit((prev) => ({ ...prev, trimStartMs: start, trimEndMs: end }))}
            accent={palette.accent}
            track={palette.track}
            text={palette.muted}
          />

          <View style={styles.toolRow}>
            <Pressable
              onPress={() => setEdit((p) => ({ ...p, muteAudio: !p.muteAudio }))}
              style={[styles.toolBtn, { borderColor: palette.track }]}
            >
              {edit.muteAudio ? (
                <VolumeX size={18} color={palette.text} />
              ) : (
                <Volume2 size={18} color={palette.text} />
              )}
              <Text style={[styles.toolBtnText, { color: palette.muted }]}>
                {edit.muteAudio ? 'Muted' : 'Sound on'}
              </Text>
            </Pressable>

            <Pressable onPress={addBlurSpot} style={[styles.toolBtn, { borderColor: palette.track }]}>
              <Plus size={18} color={palette.text} />
              <Text style={[styles.toolBtnText, { color: palette.muted }]}>Blur area</Text>
            </Pressable>

            {Platform.OS !== 'web' ? (
              <Pressable
                onPress={() => void openNativeStudio()}
                style={[styles.toolBtn, { borderColor: palette.track }]}
              >
                <Text style={[styles.toolBtnText, { color: palette.accent }]}>Crop & rotate</Text>
              </Pressable>
            ) : null}
          </View>

          {edit.blurSpots.length > 0 ? (
            <Text style={[styles.blurNote, { color: palette.muted }]}>
              Blur areas show in preview. Trim and mute apply when you send.
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function BlurSpotOverlay({
  spot,
  previewSize,
  onRemove,
}: {
  spot: ComposerVideoBlurSpot;
  previewSize: { w: number; h: number };
  onRemove: () => void;
}) {
  const size = Math.max(48, spot.r * previewSize.w * 2);
  const left = spot.x * previewSize.w - size / 2;
  const top = spot.y * previewSize.h - size / 2;
  const pan = useRef({ x: spot.x, y: spot.y });
  const [pos, setPos] = useState({ x: spot.x, y: spot.y });

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      pan.current = pos;
    },
    onPanResponderMove: (_, g) => {
      const nx = Math.max(0.08, Math.min(0.92, pan.current.x + g.dx / previewSize.w));
      const ny = Math.max(0.08, Math.min(0.92, pan.current.y + g.dy / previewSize.h));
      setPos({ x: nx, y: ny });
    },
  });

  const px = pos.x * previewSize.w - size / 2;
  const py = pos.y * previewSize.h - size / 2;

  return (
    <View
      style={[styles.blurSpot, { left: px, top: py, width: size, height: size, borderRadius: size / 2 }]}
      {...responder.panHandlers}
    >
      <BlurView intensity={55} tint="dark" style={StyleSheet.absoluteFill} />
      <Pressable onPress={onRemove} style={styles.blurRemove} hitSlop={8}>
        <X size={10} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: { fontSize: 17, fontWeight: '800' },
  previewWrap: {
    flex: 1,
    marginHorizontal: 12,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  previewVideo: { width: '100%', height: '100%' },
  tools: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 24,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  timelineWrap: { marginBottom: 12 },
  timelineLabel: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  timelineHint: { fontSize: 11, marginTop: 6, lineHeight: 15 },
  timelineBar: { height: 36, borderRadius: 8, position: 'relative', overflow: 'visible' },
  timelineActive: { position: 'absolute', top: 0, bottom: 0, borderRadius: 8, opacity: 0.35 },
  timelineHandle: {
    position: 'absolute',
    top: 4,
    width: 20,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    backgroundColor: '#fff',
  },
  toolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toolBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toolBtnText: { fontSize: 12, fontWeight: '600' },
  blurNote: { fontSize: 11, marginTop: 10, lineHeight: 15 },
  blurSpot: {
    position: 'absolute',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  blurRemove: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.65)',
  },
});
