import { Languages, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import type { ShellTheme } from '../lib/shellTheme';

type Props = {
  translationLanguageLabel: string;
  autoTranslateEnabled: boolean;
  onOpenTranslationLanguagePicker?: () => void;
  onToggleAutoTranslate?: (enabled: boolean) => void;
  darkMode?: boolean;
  /** When set, rows use Telegram-style squircles and theme tokens (omit legacy card). */
  theme?: ShellTheme;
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

export function AutoTranslateSettingsScreen({
  translationLanguageLabel,
  autoTranslateEnabled,
  onOpenTranslationLanguagePicker,
  onToggleAutoTranslate,
  darkMode = false,
  theme: themeProp,
}: Props) {
  if (themeProp) {
    const t = themeProp;
    return (
      <View>
        <Pressable
          style={({ pressed }) => [styles.row, { borderBottomColor: t.borderSubtle }, pressed && { opacity: 0.92 }]}
          onPress={onOpenTranslationLanguagePicker}
          disabled={!onOpenTranslationLanguagePicker}
        >
          <Squircle backgroundColor={t.accent}>
            <Languages size={20} color={t.accentFg} strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: t.text }]}>Target language</Text>
            <Text style={[styles.rowSub, { color: t.textMuted }]}>{translationLanguageLabel}</Text>
          </View>
        </Pressable>
        <View style={[styles.row, styles.rowLast]}>
          <Squircle backgroundColor="#0d9488">
            <Sparkles size={20} color="#ecfdf5" strokeWidth={2.2} />
          </Squircle>
          <View style={styles.rowBody}>
            <Text style={[styles.rowTitle, { color: t.text }]}>Auto translate</Text>
            <Text style={[styles.rowSub, { color: t.textMuted }]}>Translate incoming messages automatically.</Text>
          </View>
          <Switch
            value={autoTranslateEnabled}
            onValueChange={onToggleAutoTranslate}
            disabled={!onToggleAutoTranslate}
            thumbColor={autoTranslateEnabled ? '#c7d2fe' : '#f8fafc'}
            trackColor={{ false: '#cbd5e1', true: '#6366f1' }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, darkMode && styles.cardDark]}>
      <Pressable style={styles.row} onPress={onOpenTranslationLanguagePicker} disabled={!onOpenTranslationLanguagePicker}>
        <View style={styles.rowBody}>
          <Text style={[styles.rowMeta, darkMode && styles.rowMetaDark]}>Target language</Text>
          <Text style={[styles.rowValue, darkMode && styles.rowValueDark]}>{translationLanguageLabel}</Text>
        </View>
      </Pressable>
      <View style={[styles.row, styles.rowLast]}>
        <View style={styles.rowBody}>
          <Text style={[styles.rowMeta, darkMode && styles.rowMetaDark]}>Auto translate</Text>
          <Text style={[styles.rowMuted, darkMode && styles.rowMutedDark]}>
            Translate incoming messages automatically.
          </Text>
        </View>
        <Switch
          value={autoTranslateEnabled}
          onValueChange={onToggleAutoTranslate}
          disabled={!onToggleAutoTranslate}
          thumbColor={autoTranslateEnabled ? '#c7d2fe' : '#f8fafc'}
          trackColor={{ false: '#cbd5e1', true: '#6366f1' }}
        />
      </View>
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
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLast: { borderBottomWidth: 0 },
  rowBody: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  rowSub: { marginTop: 3, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.36)',
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  cardDark: { backgroundColor: '#0b1220', borderColor: 'rgba(148, 163, 184, 0.25)' },
  rowMeta: { fontSize: 12, fontWeight: '600', color: '#64748b' },
  rowMetaDark: { color: '#94a3b8' },
  rowValue: { marginTop: 3, fontSize: 16, fontWeight: '600', color: '#0f172a' },
  rowValueDark: { color: '#e2e8f0' },
  rowMuted: { marginTop: 3, fontSize: 12, color: '#64748b' },
  rowMutedDark: { color: '#94a3b8' },
});
