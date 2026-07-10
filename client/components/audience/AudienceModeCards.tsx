import { Eye, Lock, TrendingUp } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { uiImpactLight } from '../../lib/haptics';
import type { DropAudienceMode } from '../../lib/dropAudienceTypes';

type ModeOption = {
  id: DropAudienceMode;
  title: string;
  description: string;
  icon: React.ReactNode;
};

type Props = {
  value: DropAudienceMode;
  options: ModeOption[];
  onChange: (mode: DropAudienceMode) => void;
  restrictWarn?: string | null;
};

export function audienceModeIcons(theme: { accent: string; text: string }) {
  return {
    everyone: <Eye size={18} color={theme.accent} />,
    restrict: <Lock size={18} color={theme.text} />,
    promote: <TrendingUp size={18} color={theme.accent} />,
  };
}

export default function AudienceModeCards({ value, options, onChange, restrictWarn }: Props) {
  const { theme } = useShellTheme();

  return (
    <View style={styles.wrap}>
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <Pressable
            key={opt.id}
            onPress={() => {
              uiImpactLight();
              onChange(opt.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[
              styles.card,
              {
                borderColor: active ? theme.accent : theme.border,
                // Keep the active state subtle (professional) instead of using a strong accent fill.
                backgroundColor: theme.surface,
              },
            ]}
          >
            <View style={styles.cardTop}>
              {opt.icon}
              <Text style={[styles.title, { color: active ? theme.accent : theme.text }]}>{opt.title}</Text>
            </View>
            <Text style={[styles.desc, { color: theme.textMuted }]}>{opt.description}</Text>
          </Pressable>
        );
      })}
      {value === 'restrict' && restrictWarn ? (
        <View style={[styles.warn, { backgroundColor: theme.errorBg }]}>
          <Text style={[styles.warnText, { color: theme.errorText }]}>{restrictWarn}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 15, fontWeight: '800' },
  desc: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  warn: { borderRadius: 10, padding: 10 },
  warnText: { fontSize: 13, fontWeight: '700' },
});
