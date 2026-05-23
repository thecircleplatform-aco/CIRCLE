import { Bookmark, ChevronDown, ChevronUp, Mic, Square } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import {
  createVoiceRoomClip,
  listVoiceRoomClips,
  type VoiceRoomClip,
} from '../../lib/voiceRoomClipsApi';
import { uploadVoiceToR2 } from '../../lib/voiceSend';
import { stageLabel } from '../../lib/voiceTranscriptionTypes';
import { VoiceTranscriptPanel } from './VoiceTranscriptPanel';
import { resolveTranscriptForMode } from '../../lib/voiceTranscriptionTypes';

type Props = {
  roomId: string;
  userId: string | null;
  preferredLang?: string;
};

function ClipRow({
  clip,
  preferredLang,
}: {
  clip: VoiceRoomClip;
  preferredLang: string;
}) {
  const { theme } = useShellTheme();
  const [expanded, setExpanded] = useState(false);
  const meta = clip.voiceTranscriptMeta;
  const processing = meta && meta.stage !== 'ready' && meta.stage !== 'failed';
  const display = resolveTranscriptForMode(meta ?? undefined, clip.voiceTranscript ?? undefined, 'enhanced', preferredLang);

  return (
    <View style={[styles.clipCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 }]}>
      <Pressable onPress={() => setExpanded((v) => !v)} style={styles.clipHead}>
        <Text style={[styles.clipTitle, { color: theme.text }]} numberOfLines={1}>
          {clip.title?.trim() || 'Room moment'}
        </Text>
        {expanded ? (
          <ChevronUp size={16} color={theme.textMuted} />
        ) : (
          <ChevronDown size={16} color={theme.textMuted} />
        )}
      </Pressable>
      {processing ? (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={theme.accent} />
          <Text style={[styles.statusText, { color: theme.textMuted }]}>
            {stageLabel(meta?.stage) || 'Processing…'}
          </Text>
        </View>
      ) : null}
      {expanded && (display.trim() || meta) ? (
        <VoiceTranscriptPanel
          outgoing={false}
          expanded
          onToggleExpanded={() => setExpanded(false)}
          displayText={display}
          mode="enhanced"
          onModeChange={() => {}}
          processing={Boolean(processing)}
          statusLine={stageLabel(meta?.stage)}
          busy={false}
          error={meta?.error ?? null}
          showAiBadge={meta?.showAiBadge !== false}
          detectedLanguage={meta?.detectedLanguage}
          onTranslate={() => {}}
          summary={meta?.summary}
          keyPoints={meta?.keyPoints}
          hasTranslation={Boolean(meta?.translations?.[preferredLang])}
        />
      ) : display.trim() && !expanded ? (
        <Text style={[styles.clipPreview, { color: theme.textMuted }]} numberOfLines={2}>
          {display}
        </Text>
      ) : null}
    </View>
  );
}

export default function VoiceRoomClipsDrawer({ roomId, userId, preferredLang = 'en' }: Props) {
  const { theme } = useShellTheme();
  const [open, setOpen] = useState(false);
  const [clips, setClips] = useState<VoiceRoomClip[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId || !roomId) return;
    setLoading(true);
    try {
      const list = await listVoiceRoomClips(userId, roomId);
      setClips(list);
    } catch (e) {
      console.warn('[voice room clips]', e);
    } finally {
      setLoading(false);
    }
  }, [userId, roomId]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const t = setInterval(() => void refresh(), 4000);
    return () => clearInterval(t);
  }, [open, refresh]);

  const voice = useVoiceRecorder({
    connected: Boolean(userId),
    holdReleaseBehavior: 'send',
    onSendRequested: async (payload) => {
      if (!userId) return;
      setSaving(true);
      try {
        const { publicUrl } = await uploadVoiceToR2(payload);
        await createVoiceRoomClip(userId, roomId, {
          mediaUrl: publicUrl,
          mimeType: payload.mimeType,
          durationMs: payload.durationMs,
          title: 'Room moment',
          autoTranscribe: true,
        });
        await refresh();
      } catch (e) {
        Alert.alert('Save clip', e instanceof Error ? e.message : String(e));
      } finally {
        setSaving(false);
      }
    },
  });

  const recording = voice.phase === 'recording' || voice.phase === 'paused';

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable
        onPress={() => setOpen((v) => !v)}
        style={[styles.fab, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
        accessibilityRole="button"
        accessibilityLabel={open ? 'Hide room clips' : 'Room clips and transcripts'}
      >
        <Bookmark size={18} color={theme.accent} strokeWidth={2.2} />
        {clips.length > 0 ? (
          <View style={[styles.badge, { backgroundColor: theme.accent }]}>
            <Text style={[styles.badgeText, { color: theme.accentFg }]}>{clips.length}</Text>
          </View>
        ) : null}
      </Pressable>

      {open ? (
        <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <Text style={[styles.panelTitle, { color: theme.text }]}>Room clips</Text>
          <Text style={[styles.panelSub, { color: theme.textMuted }]}>
            Save a moment — AI transcribes speech automatically.
          </Text>

          <View style={styles.recordRow}>
            <Pressable
              onPressIn={() => voice.onMicPressIn()}
              onPressOut={() => voice.onMicPressOut()}
              disabled={saving || !userId}
              style={[
                styles.recordBtn,
                { backgroundColor: recording ? '#ef4444' : theme.accentSoft, borderColor: theme.accent },
              ]}
            >
              {recording ? (
                <Square size={16} color="#fff" fill="#fff" />
              ) : (
                <Mic size={18} color={theme.accent} strokeWidth={2.2} />
              )}
            </Pressable>
            <Text style={[styles.recordHint, { color: theme.textMuted }]}>
              {saving
                ? 'Saving…'
                : recording
                  ? 'Recording — release to save'
                  : 'Hold to capture audio from this session'}
            </Text>
          </View>

          {loading && clips.length === 0 ? (
            <ActivityIndicator color={theme.accent} style={{ marginTop: 12 }} />
          ) : (
            <ScrollView style={styles.list} nestedScrollEnabled>
              {clips.map((c) => (
                <ClipRow key={c.id} clip={c} preferredLang={preferredLang} />
              ))}
              {clips.length === 0 ? (
                <Text style={[styles.empty, { color: theme.textMuted }]}>No clips yet.</Text>
              ) : null}
            </ScrollView>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: 12,
    bottom: 100,
    zIndex: 40,
    maxWidth: 320,
    alignItems: 'flex-end',
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 10, fontWeight: '800' },
  panel: {
    marginTop: 8,
    width: 300,
    maxHeight: 340,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  panelTitle: { fontSize: 15, fontWeight: '800' },
  panelSub: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  recordRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  recordBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordHint: { flex: 1, fontSize: 12, lineHeight: 16 },
  list: { marginTop: 10, maxHeight: 200 },
  clipCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    marginBottom: 8,
  },
  clipHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clipTitle: { fontSize: 13, fontWeight: '700', flex: 1 },
  clipPreview: { fontSize: 12, marginTop: 6, lineHeight: 17 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  statusText: { fontSize: 12 },
  empty: { fontSize: 12, textAlign: 'center', paddingVertical: 16 },
});
