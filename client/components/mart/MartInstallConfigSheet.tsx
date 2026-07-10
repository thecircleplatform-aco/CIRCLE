import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCatalogKind } from '../../lib/circleCatalogApi';

type Props = {
  visible: boolean;
  kind: CircleCatalogKind | null;
  title: string;
  onClose: () => void;
  onConfirm: (config: Record<string, string>) => void;
};

export default function MartInstallConfigSheet({
  visible,
  kind,
  title,
  onClose,
  onConfirm,
}: Props) {
  const { theme } = useShellTheme();
  const [name, setName] = useState('');

  const label =
    kind === 'family' ? 'Family name' : kind === 'class_study' ? 'Class name' : 'Name';

  const handleConfirm = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (kind === 'family') onConfirm({ familyName: trimmed, title: trimmed });
    else if (kind === 'class_study') onConfirm({ className: trimmed, title: trimmed });
    else onConfirm({ title: trimmed });
    setName('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <Text style={{ color: theme.textMuted, marginBottom: 12, fontSize: 14 }}>
            {kind === 'family'
              ? 'Name your family circle before installing.'
              : 'Name your class or study group before installing.'}
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={label}
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg }]}
            autoFocus
          />
          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.btn, { borderColor: theme.border }]}>
              <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              disabled={!name.trim()}
              style={[styles.btn, { backgroundColor: theme.accent, opacity: name.trim() ? 1 : 0.5 }]}
            >
              <Text style={{ color: theme.accentFg, fontWeight: '800' }}>Install</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    paddingBottom: 28,
  },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 6 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginBottom: 16,
  },
  actions: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
