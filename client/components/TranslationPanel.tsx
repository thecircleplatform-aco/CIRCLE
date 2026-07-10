import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  originalText: string;
  translatedText: string;
  languageLabel: string;
  onClose: () => void;
};

export function TranslationPanel({
  visible,
  originalText,
  translatedText,
  languageLabel,
  onClose,
}: Props) {
  const { theme } = useShellTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>Translation</Text>
          <Text style={[styles.meta, { color: theme.textMuted }]}>
            {languageLabel ? `Translated to ${languageLabel}` : 'Translated'}
          </Text>

          <View style={[styles.block, { borderColor: theme.border }]}>
            <Text style={[styles.blockTitle, { color: theme.textMuted }]}>Original</Text>
            <Text style={[styles.blockBody, { color: theme.text }]} selectable>
              {originalText}
            </Text>
          </View>

          <View style={[styles.block, styles.blockLast, { borderColor: theme.border }]}>
            <Text style={[styles.blockTitle, { color: theme.textMuted }]}>Translation</Text>
            <Text style={[styles.blockBody, { color: theme.text }]} selectable>
              {translatedText}
            </Text>
          </View>

          <Pressable
            style={[styles.close, { backgroundColor: theme.accent }]}
            onPress={onClose}
          >
            <Text style={styles.closeText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.48)' },
  card: {
    borderRadius: 16,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  title: { fontSize: 17, fontWeight: '700' },
  meta: { marginTop: 4, fontSize: 12, fontWeight: '500' },
  block: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  blockLast: {
    marginBottom: 4,
  },
  blockTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.04,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  blockBody: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  close: {
    marginTop: 16,
    alignSelf: 'stretch',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  closeText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
});
