import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Clock } from 'lucide-react-native';

import type { PublicCircleWizardState } from '../../lib/circleStudioPublicWizard';
import { publicWizardCountdownMs } from '../../lib/circleStudioPublicWizard';

type Props = {
  state: PublicCircleWizardState;
  darkMode?: boolean;
  onPress: () => void;
};

function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function CircleStudioApplicationBanner({ state, darkMode = false, onPress }: Props) {
  const [remaining, setRemaining] = useState(() => publicWizardCountdownMs(state));
  const surface = darkMode ? '#1c1c1e' : '#ffffff';
  const border = darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.08)';
  const ink = darkMode ? '#f1f5f9' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const accent = '#2481CC';

  useEffect(() => {
    const tick = () => setRemaining(publicWizardCountdownMs(state));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [state.acceptAt, state.submittedAt, state]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="View public Circle application status"
      onPress={onPress}
      style={({ pressed }) => [
        styles.shell,
        { backgroundColor: surface, borderColor: border, opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: `${accent}18` }]}>
        <Clock size={18} color={accent} strokeWidth={2.2} />
      </View>
      <View style={styles.meta}>
        <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
          Application · @{state.slug}.circle
        </Text>
        <Text style={[styles.sub, { color: muted }]} numberOfLines={1}>
          Review in progress · {formatCountdown(remaining)} left
        </Text>
      </View>
      <ChevronRight size={20} color={muted} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
  },
  sub: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
