import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useShellTheme } from '@/contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  draft: string;
  busy?: boolean;
  onChangeDraft: (text: string) => void;
  onCancel: () => void;
  onSave: () => void;
};

export function CircleOfficialAnnouncementEditModal({
  visible,
  draft,
  busy = false,
  onChangeDraft,
  onCancel,
  onSave,
}: Props) {
  const { theme, mode } = useShellTheme();
  const dark = mode === 'dark';
  const surface = dark ? '#111111' : '#ffffff';
  const border = dark ? '#2a2a2a' : '#e5e7eb';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={onCancel} disabled={busy} />
        <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
          <View style={[styles.accentBar, { backgroundColor: theme.accent }]} />
          <Text style={[styles.title, { color: theme.text }]}>Edit announcement</Text>
          <TextInput
            value={draft}
            onChangeText={onChangeDraft}
            multiline
            maxLength={4000}
            editable={!busy}
            placeholder="Announcement text"
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor: border,
                backgroundColor: dark ? '#0a0a0a' : '#f8fafc',
              },
            ]}
          />
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              disabled={busy}
              style={({ pressed }) => [
                styles.btn,
                styles.btnSecondary,
                { borderColor: border, backgroundColor: dark ? '#1a1a1a' : theme.surface2 },
                pressed && !busy && styles.pressed,
              ]}
            >
              <Text style={[styles.btnSecondaryText, { color: theme.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onSave}
              disabled={busy || !draft.trim()}
              style={({ pressed }) => [
                styles.btn,
                { backgroundColor: theme.accent },
                pressed && !busy && styles.pressed,
                (busy || !draft.trim()) && styles.disabled,
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#ffffff" size="small" />
              ) : (
                <Text style={styles.btnPrimaryText}>Save</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingBottom: 16,
    overflow: 'hidden',
  },
  accentBar: {
    height: 3,
    marginHorizontal: -18,
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 12,
  },
  input: {
    minHeight: 140,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondary: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnSecondaryText: {
    fontSize: 15,
    fontWeight: '800',
  },
  btnPrimaryText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
  pressed: { opacity: 0.9 },
  disabled: { opacity: 0.6 },
});
