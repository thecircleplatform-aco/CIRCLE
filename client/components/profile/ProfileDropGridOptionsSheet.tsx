import { Eye, Trash2 } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { DropPost } from '../../lib/dropsApi';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  visible: boolean;
  item: DropPost | null;
  onClose: () => void;
  onPreview: (item: DropPost) => void;
  onDelete: (item: DropPost) => void;
};

function labelFor(t: (key: string) => string, key: string, fallback: string): string {
  const v = t(key);
  return v !== key ? v : fallback;
}

export default function ProfileDropGridOptionsSheet({
  visible,
  item,
  onClose,
  onPreview,
  onDelete,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  if (!item) return null;

  const sheetBg = theme.mode === 'dark' ? theme.elevated : theme.surface;
  const previewLabel = labelFor(t, 'profile.previewDropsFeedMenu', 'View in feed preview');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('notes.cancel')} />
      <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: theme.borderSubtle }]}>
        <Pressable
          style={({ pressed }) => [
            styles.rowBtn,
            { backgroundColor: theme.inputBg, borderColor: theme.inputBorder },
            pressed && { backgroundColor: theme.listRowPressed },
          ]}
          onPress={() => {
            onClose();
            onPreview(item);
          }}
        >
          <Eye size={20} color={theme.icon} strokeWidth={2} />
          <Text style={[styles.rowLabel, { color: theme.text }]}>{previewLabel}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.rowBtn,
            { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            pressed && { opacity: 0.9 },
          ]}
          onPress={() => {
            onClose();
            onDelete(item);
          }}
        >
          <Trash2 size={20} color={theme.error} strokeWidth={2} />
          <Text style={[styles.rowLabel, { color: theme.error }]}>
            {labelFor(t, 'drops.delete.action', 'Delete')}
          </Text>
        </Pressable>

        <Pressable style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]} onPress={onClose}>
          <Text style={[styles.cancelTxt, { color: theme.textMuted }]}>{t('notes.cancel')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontSize: 16, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 12 },
  cancelTxt: { fontSize: 15, fontWeight: '600' },
});
