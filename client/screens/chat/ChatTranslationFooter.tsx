import React, { useState } from 'react';
import { Globe } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  translatedText: string;
  originalText?: string;
  outgoing: boolean;
  languageLabel?: string;
};

/** Inline translation block attached below bubble content (tap to toggle original). */
export function ChatTranslationFooter({
  translatedText,
  originalText,
  outgoing,
  languageLabel,
}: Props) {
  const { theme } = useShellTheme();
  const [showOriginal, setShowOriginal] = useState(false);
  const canToggle = Boolean(originalText?.trim());
  const display = showOriginal && originalText ? originalText : translatedText;

  if (!translatedText.trim()) return null;

  return (
    <Pressable
      onPress={canToggle ? () => setShowOriginal((v) => !v) : undefined}
      disabled={!canToggle}
      style={[
        styles.wrap,
        {
          backgroundColor: theme.chatTranslationBg,
          borderColor: theme.chatTranslationBorder,
        },
        outgoing ? styles.wrapOutgoing : styles.wrapIncoming,
      ]}
      accessibilityRole="button"
      accessibilityLabel={showOriginal ? 'Show translation' : 'Show original'}
    >
      <View style={styles.header}>
        <Globe size={12} color={theme.accent} strokeWidth={2.2} />
        <Text style={[styles.kicker, { color: theme.accent }]}>
          {showOriginal ? 'Original' : languageLabel ? `Translated · ${languageLabel}` : 'Translated'}
        </Text>
      </View>
      <Text style={[styles.body, { color: theme.chatTranslationText }]} numberOfLines={12}>
        {display}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 4,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  wrapIncoming: { alignSelf: 'flex-start' },
  wrapOutgoing: { alignSelf: 'flex-end' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 4 },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.1 },
  body: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
