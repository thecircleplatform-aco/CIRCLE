import { Bot } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  prompt: string;
  suggestLabel: string;
  thinkingLabel: string;
  rationale?: string | null;
  aiSuggested?: boolean;
  aiSuggestedLabel?: string;
  busy?: boolean;
  onSuggest: () => void;
};

export default function AudienceAiCopilotCard({
  prompt,
  suggestLabel,
  thinkingLabel,
  rationale,
  aiSuggested,
  aiSuggestedLabel,
  busy,
  onSuggest,
}: Props) {
  const { theme } = useShellTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
      <View style={styles.row}>
        <Bot size={18} color={theme.textMuted} />
        <Text style={[styles.prompt, { color: theme.text }]}>{prompt}</Text>
      </View>
      {rationale ? (
        <Text style={[styles.rationale, { color: theme.textMuted }]}>{rationale}</Text>
      ) : null}
      {aiSuggested && aiSuggestedLabel ? (
        <Text style={[styles.badge, { color: theme.textMuted }]}>{aiSuggestedLabel}</Text>
      ) : null}
      <Pressable
        onPress={onSuggest}
        disabled={busy}
        style={[styles.btn, { backgroundColor: theme.accent, opacity: busy ? 0.7 : 1 }]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={theme.accentFg} />
        ) : (
          <Text style={[styles.btnText, { color: theme.accentFg }]}>{busy ? thinkingLabel : suggestLabel}</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prompt: { flex: 1, fontSize: 14, fontWeight: '700' },
  rationale: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  badge: { fontSize: 12, fontWeight: '800' },
  btn: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 120,
    alignItems: 'center',
  },
  btnText: { fontSize: 13, fontWeight: '800' },
});
