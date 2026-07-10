import { Pencil, RotateCcw, X } from 'lucide-react-native';
import { MotiView } from 'moti';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';

import { TelegramClock } from '@/components/chat/TelegramClock';
import { DeletedMessageTombstone } from '@/components/chat/DeletedMessageTombstone';

type Props = {
  /** Server timestamp when the recall window closes. */
  recallableUntil: number;
  /** Shown after the window closes. */
  tombstoneText: string;
  tombstoneTextStyle?: StyleProp<TextStyle>;
  onRecall: () => void;
  /** Text messages only — inline edit in this bubble row. */
  onEdit?: () => void;
  /** Inline edit mode (stays in the message row). */
  editing?: boolean;
  editDraft?: string;
  onEditDraftChange?: (text: string) => void;
  onEditSave?: () => void;
  onEditCancel?: () => void;
  darkMode?: boolean;
  busy?: boolean;
};

const TICK_MS = 47;

function formatRemaining(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  const cs = Math.floor((clamped % 1000) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/**
 * Sender-only delete undo: compact countdown row (same size as deleted tombstone).
 * Tap → Edit / Recall actions; Edit opens inline right here.
 */
export function RecallCountdownBubble({
  recallableUntil,
  tombstoneText,
  tombstoneTextStyle,
  onRecall,
  onEdit,
  editing = false,
  editDraft = '',
  onEditDraftChange,
  onEditSave,
  onEditCancel,
  darkMode = false,
  busy = false,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [optionsOpen, setOptionsOpen] = useState(false);

  const remaining = recallableUntil - nowMs;
  const expired = remaining <= 0;

  useEffect(() => {
    if (expired) return;
    const interval = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, [expired]);

  useEffect(() => {
    if (editing) setOptionsOpen(false);
  }, [editing]);

  const accent = darkMode ? '#6AB3F3' : '#0A84FF';
  const labelColor = darkMode ? 'rgba(255,255,255,0.62)' : 'rgba(15,23,42,0.55)';
  const inputColor = darkMode ? '#f1f5f9' : '#0f172a';
  const hairline = darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)';
  const actionBg = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';

  const countdownLabel = useMemo(() => formatRemaining(remaining), [remaining]);

  if (expired) {
    return <DeletedMessageTombstone text={tombstoneText} textStyle={tombstoneTextStyle} />;
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => {
          if (editing || busy) return;
          setOptionsOpen((v) => !v);
        }}
        disabled={busy || editing}
        accessibilityRole="button"
        accessibilityLabel={`Recall message, ${countdownLabel} left`}
        style={({ pressed }) => [styles.timerRow, (pressed || busy) && !editing && { opacity: 0.72 }]}
      >
        <TelegramClock size={14} color={accent} />
        <Text style={[styles.inlineLabel, tombstoneTextStyle, { color: labelColor }]} numberOfLines={1}>
          {editing ? 'Editing' : 'Recall'}
          <Text style={[styles.countdownInline, { color: accent }]}>{` · ${countdownLabel}`}</Text>
        </Text>
      </Pressable>

      {editing ? (
        <MotiView
          from={{ opacity: 0, translateY: 4 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 180 }}
          style={[styles.editBox, { borderColor: hairline }]}
        >
          <TextInput
            value={editDraft}
            onChangeText={onEditDraftChange}
            multiline
            autoFocus
            editable={!busy}
            placeholder="Edit message…"
            placeholderTextColor={darkMode ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.45)'}
            style={[
              styles.editInput,
              { color: inputColor },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
          <View style={styles.editActions}>
            <Pressable
              onPress={onEditCancel}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Cancel edit"
              style={({ pressed }) => [styles.actionPill, { backgroundColor: actionBg }, pressed && { opacity: 0.7 }]}
            >
              <X size={13} color={labelColor} strokeWidth={2.2} />
              <Text style={[styles.actionLabel, { color: labelColor }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onEditSave}
              disabled={busy || !editDraft.trim()}
              accessibilityRole="button"
              accessibilityLabel="Save edit"
              style={({ pressed }) => [
                styles.actionPill,
                { backgroundColor: actionBg },
                (pressed || busy || !editDraft.trim()) && { opacity: 0.6 },
              ]}
            >
              <Pencil size={13} color={accent} strokeWidth={2.2} />
              <Text style={[styles.actionLabel, { color: accent }]}>Save</Text>
            </Pressable>
          </View>
        </MotiView>
      ) : null}

      {optionsOpen && !editing ? (
        <MotiView
          from={{ opacity: 0, translateY: 4 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 160 }}
          style={styles.optionsRow}
        >
          {onEdit ? (
            <Pressable
              onPress={() => {
                setOptionsOpen(false);
                onEdit();
              }}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Edit message"
              style={({ pressed }) => [
                styles.actionPill,
                styles.optionPill,
                { backgroundColor: actionBg },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Pencil size={13} color={accent} strokeWidth={2.2} />
              <Text style={[styles.actionLabel, { color: accent }]}>Edit</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              setOptionsOpen(false);
              onRecall();
            }}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Recall message"
            style={({ pressed }) => [
              styles.actionPill,
              styles.optionPill,
              { backgroundColor: actionBg },
              pressed && { opacity: 0.7 },
            ]}
          >
            <RotateCcw size={13} color={accent} strokeWidth={2.2} />
            <Text style={[styles.actionLabel, { color: accent }]}>Recall</Text>
          </Pressable>
        </MotiView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    maxWidth: '100%',
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  inlineLabel: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  countdownInline: {
    fontStyle: 'normal',
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  editBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    gap: 6,
  },
  editInput: {
    fontSize: 15,
    lineHeight: 20,
    minHeight: 36,
    maxHeight: 120,
    paddingVertical: 2,
    paddingHorizontal: 0,
    textAlignVertical: 'top',
  },
  editActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  optionPill: {
    flex: 1,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
