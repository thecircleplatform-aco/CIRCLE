import { Mic, Sparkles } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import type { ShellTheme } from '../lib/shellTheme';

type Props = {
  theme: ShellTheme;
  autoTranscribeEnabled: boolean;
  aiEnhanceEnabled: boolean;
  showAiBadge: boolean;
  onToggleAutoTranscribe?: (enabled: boolean) => void;
  onToggleAiEnhance?: (enabled: boolean) => void;
  onToggleShowAiBadge?: (enabled: boolean) => void;
};

const SQUIRCLE = 40;
const S_RADIUS = 12;

function Squircle({ backgroundColor, children }: { backgroundColor: string; children: React.ReactNode }) {
  return (
    <View style={[styles.squircle, { backgroundColor }]}>
      {children}
    </View>
  );
}

function PrefSwitchRow({
  theme,
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  isLast,
}: {
  theme: ShellTheme;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange?: (v: boolean) => void;
  isLast?: boolean;
}) {
  return (
    <View style={[styles.row, !isLast && { borderBottomColor: theme.borderSubtle, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      {icon}
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: theme.textMuted }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={!onValueChange}
        thumbColor={value ? '#c7d2fe' : '#f8fafc'}
        trackColor={{ false: '#cbd5e1', true: '#6366f1' }}
      />
    </View>
  );
}

export function VoiceTranscriptionSettings({
  theme,
  autoTranscribeEnabled,
  aiEnhanceEnabled,
  showAiBadge,
  onToggleAutoTranscribe,
  onToggleAiEnhance,
  onToggleShowAiBadge,
}: Props) {
  return (
    <View>
      <PrefSwitchRow
        theme={theme}
        icon={
          <Squircle backgroundColor={theme.accent}>
            <Mic size={20} color={theme.accentFg} strokeWidth={2.2} />
          </Squircle>
        }
        title="Auto transcribe voice"
        subtitle="Understand voice messages when they arrive (server processing)."
        value={autoTranscribeEnabled}
        onValueChange={onToggleAutoTranscribe}
      />
      <PrefSwitchRow
        theme={theme}
        icon={
          <Squircle backgroundColor="#0d9488">
            <Sparkles size={20} color="#ecfdf5" strokeWidth={2.2} />
          </Squircle>
        }
        title="AI clarity"
        subtitle="Improve readability while keeping tone and personality."
        value={aiEnhanceEnabled}
        onValueChange={onToggleAiEnhance}
      />
      <PrefSwitchRow
        theme={theme}
        icon={
          <Squircle backgroundColor="#7c3aed">
            <Sparkles size={20} color="#f5f3ff" strokeWidth={2.2} />
          </Squircle>
        }
        title="Show AI badge"
        subtitle="Display an AI label on enhanced transcripts."
        value={showAiBadge}
        onValueChange={onToggleShowAiBadge}
        isLast
      />
    </View>
  );
}

const styles = StyleSheet.create({
  squircle: {
    width: SQUIRCLE,
    height: SQUIRCLE,
    borderRadius: S_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  rowSub: { marginTop: 3, fontSize: 13, fontWeight: '500', lineHeight: 18 },
});
