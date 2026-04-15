import React from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TRANSLATION_LANGUAGES } from '../lib/translationLanguages';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSelect: (code: string, label: string) => void;
};

export function TranslationLanguagePicker({ visible, onClose, onSelect }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close language list"
        />
        <View style={styles.sheet}>
        <Text style={styles.title}>Translate to</Text>
        <FlatList
          data={TRANSLATION_LANGUAGES}
          keyExtractor={(it) => it.code}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => {
                onSelect(item.code, item.label);
                onClose();
              }}
            >
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.code}>{item.code}</Text>
            </Pressable>
          )}
        />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  sheet: {
    maxHeight: '72%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 24,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  rowPressed: {
    backgroundColor: '#f8fafc',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  code: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '500',
  },
});
