import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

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
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Translation</Text>
          <Text style={styles.meta}>{`Translated to ${languageLabel}`}</Text>
          <Text style={styles.blockTitle}>Original</Text>
          <Text style={styles.blockBody}>{originalText}</Text>
          <Text style={styles.blockTitle}>Translated</Text>
          <Text style={styles.blockBody}>{translatedText}</Text>
          <Pressable style={styles.close} onPress={onClose}>
            <Text style={styles.closeText}>Done</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 18 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.45)' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  meta: { marginTop: 4, fontSize: 12, color: '#64748b' },
  blockTitle: { marginTop: 12, fontSize: 12, fontWeight: '700', color: '#64748b' },
  blockBody: { marginTop: 4, fontSize: 14, lineHeight: 20, color: '#0f172a' },
  close: {
    marginTop: 14,
    alignSelf: 'flex-end',
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#f1f5f9',
    borderRadius: 9,
  },
  closeText: { color: '#0f172a', fontWeight: '700' },
});
