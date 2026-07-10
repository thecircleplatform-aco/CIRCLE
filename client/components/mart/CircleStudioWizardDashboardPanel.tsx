import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { PublicCircleWizardState } from '../../lib/circleStudioPublicWizard';

type Props = {
  state: PublicCircleWizardState;
  darkMode?: boolean;
};

export function CircleStudioWizardDashboardPanel({ state, darkMode = false }: Props) {
  const ink = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const chipBg = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(36,129,204,0.08)';

  return (
    <View style={styles.wrap}>
      <View style={[styles.chip, { backgroundColor: chipBg }]}>
        <Text style={[styles.chipLabel, { color: muted }]}>Handle</Text>
        <Text style={[styles.chipValue, { color: ink }]}>@{state.slug}.circle</Text>
      </View>
      <View style={[styles.chip, { backgroundColor: chipBg }]}>
        <Text style={[styles.chipLabel, { color: muted }]}>Ghost</Text>
        <Text style={[styles.chipValue, { color: '#22c55e' }]}>
          {state.ghostEnabled ? 'Active' : 'Off'}
        </Text>
      </View>
      <View style={[styles.chip, { backgroundColor: chipBg }]}>
        <Text style={[styles.chipLabel, { color: muted }]}>Visibility</Text>
        <Text style={[styles.chipValue, { color: ink }]}>
          {state.safety === 'standard' ? 'Public' : 'Private'}
        </Text>
      </View>
      <Text style={[styles.hint, { color: muted }]}>
        Use the buttons below to manage members, edit info, and open your Circle chat.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
    paddingVertical: 4,
    alignSelf: 'stretch',
  },
  chip: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipLabel: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  chipValue: {
    fontSize: 14,
    fontWeight: '800',
  },
  hint: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
    textAlign: 'center',
    marginTop: 4,
  },
});
