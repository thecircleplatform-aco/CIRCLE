import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import type { PublicCircleWizardState } from '../../lib/circleStudioPublicWizard';
import { publicWizardCountdownMs } from '../../lib/circleStudioPublicWizard';

type Props = {
  state: PublicCircleWizardState;
  darkMode?: boolean;
  onComplete?: () => void;
};

function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CircleStudioWizardCountdownPanel({ state, darkMode = false, onComplete }: Props) {
  const [remaining, setRemaining] = useState(() => publicWizardCountdownMs(state));
  const ink = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const accent = '#2481CC';

  useEffect(() => {
    setRemaining(publicWizardCountdownMs(state));
    const id = setInterval(() => {
      const next = publicWizardCountdownMs(state);
      setRemaining(next);
      if (next <= 0) {
        clearInterval(id);
        onComplete?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [state.acceptAt, state.submittedAt, onComplete, state]);

  return (
    <View style={[styles.wrap, darkMode && styles.wrapDark]}>
      <AnimatedNotoEmoji emoji="⏳" size={40} compact animated />
      <Text style={[styles.timer, { color: accent }]}>{formatCountdown(remaining)}</Text>
      <Text style={[styles.label, { color: ink }]}>Review in progress</Text>
      <Text style={[styles.hint, { color: muted }]}>
        Circle is verifying @{state.slug}.circle — testing review is about 1 minute.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(36,129,204,0.08)',
  },
  wrapDark: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  timer: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
  },
});
