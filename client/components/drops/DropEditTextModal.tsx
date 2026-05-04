import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  visible: boolean;
  initialText: string;
  title: string;
  saveLabel: string;
  cancelLabel: string;
  emptyError: string;
  onClose: () => void;
  onSave: (trimmedText: string) => Promise<void>;
};

export default function DropEditTextModal({
  visible,
  initialText,
  title,
  saveLabel,
  cancelLabel,
  emptyError,
  onClose,
  onSave,
}: Props) {
  const { theme } = useShellTheme();
  const inputRef = useRef<TextInput>(null);
  const [draft, setDraft] = useState(initialText);
  const [saving, setSaving] = useState(false);
  const [emptyBlink, setEmptyBlink] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    setDraft(initialText);
    setEmptyBlink(false);
    const id = requestAnimationFrame(() => inputRef.current?.focus?.());
    return () => cancelAnimationFrame(id);
  }, [visible, initialText]);

  const submit = async () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setEmptyBlink(true);
      return;
    }
    setSaving(true);
    try {
      await onSave(trimmed);
      onClose();
    } catch {
      /* parent surfaces errors */
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]} accessible>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <TextInput
            ref={inputRef}
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              if (emptyBlink && v.trim()) setEmptyBlink(false);
            }}
            multiline
            editable={!saving}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor: emptyBlink ? 'rgba(185, 28, 28, 0.65)' : theme.border,
                backgroundColor: theme.surface2,
              },
            ]}
          />
          {emptyBlink ? (
            <Text style={styles.emptyHint} accessibilityLiveRegion="polite">
              {emptyError}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              disabled={saving}
              style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
            >
              <Text style={[styles.btnLabel, { color: theme.textMuted }]}>{cancelLabel}</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={saving}
              style={({ pressed }) => [
                styles.btnPrimary,
                { backgroundColor: theme.accent },
                pressed && styles.btnPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={saveLabel}
            >
              {saving ? (
                <ActivityIndicator size="small" color={theme.accentFg} />
              ) : (
                <Text style={[styles.btnPrimaryLabel, { color: theme.accentFg }]}>{saveLabel}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, justifyContent: 'center', padding: 20 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  card: {
    borderRadius: 16,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    ...Platform.select({
      web: {
        boxShadow: '0 16px 56px rgba(15, 23, 42, 0.22)',
      },
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.18,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
        elevation: 10,
      },
    }),
  },
  title: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  input: {
    minHeight: 120,
    maxHeight: 280,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  emptyHint: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '600',
    color: '#b91c1c',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 16,
  },
  btn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10 },
  btnPressed: { opacity: 0.72 },
  btnLabel: { fontSize: 15, fontWeight: '700' },
  btnPrimary: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    minWidth: 96,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimaryLabel: { fontSize: 15, fontWeight: '800' },
});
