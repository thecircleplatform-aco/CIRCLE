import { RotateCcw } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { TelegramClock } from '@/components/chat/TelegramClock';

type Props = {
  recoverableUntil: number;
  tombstoneText?: string;
  tombstoneTextStyle?: StyleProp<TextStyle>;
  onRecover: () => void;
  darkMode?: boolean;
  /** Static row for dust-out — no timer, no tomb. */
  frozen?: boolean;
};

const TICK_MS = 47;

function formatRemaining(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const cs = Math.floor((clamped % 1000) / 10);
  return `0:${String(totalSec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/** "Delete for me" undo — compact row matching deleted tombstone size. */
export function DeleteForMeRecoverBubble({
  recoverableUntil,
  tombstoneTextStyle,
  onRecover,
  darkMode = false,
  frozen = false,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const remaining = recoverableUntil - nowMs;
  const expired = !frozen && remaining <= 0;

  useEffect(() => {
    if (frozen || expired) return;
    const interval = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, [expired, frozen]);

  const accent = darkMode ? '#6AB3F3' : '#0A84FF';
  const labelColor = darkMode ? 'rgba(255,255,255,0.62)' : 'rgba(15,23,42,0.55)';
  const actionBg = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.045)';
  const countdownLabel = useMemo(
    () => (frozen || expired ? '0:00.00' : formatRemaining(remaining)),
    [expired, frozen, remaining]
  );

  if (expired) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.timerRow}>
        <TelegramClock size={14} color={accent} />
        <Text style={[styles.inlineLabel, tombstoneTextStyle, { color: labelColor }]} numberOfLines={1}>
          Deleted for you
          <Text style={[styles.countdownInline, { color: accent }]}>{` · ${countdownLabel}`}</Text>
        </Text>
      </View>
      {!frozen ? (
        <Pressable
          onPress={onRecover}
          accessibilityRole="button"
          accessibilityLabel="Recover message"
          style={({ pressed }) => [styles.actionPill, { backgroundColor: actionBg }, pressed && { opacity: 0.7 }]}
        >
          <RotateCcw size={13} color={accent} strokeWidth={2.2} />
          <Text style={[styles.actionLabel, { color: accent }]}>Recover</Text>
        </Pressable>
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
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
});
