import { Archive, ArchiveRestore, Pin, PinOff, Trash2 } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { Alert, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { deleteProfileNoteApi, patchNoteApi, type CircleNote } from '../../lib/notesApi';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  visible: boolean;
  note: CircleNote | null;
  sessionUserId: string;
  onClose: () => void;
  onChanged: () => void;
};

export default function NoteOptionsSheet({ visible, note, sessionUserId, onClose, onChanged }: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();

  const sheetBg = theme.mode === 'dark' ? theme.elevated : theme.surface;
  const rowSurface = { backgroundColor: theme.inputBg, borderColor: theme.inputBorder };

  const runPatch = useCallback(
    async (patch: { isPinned?: boolean; isArchived?: boolean }) => {
      if (!note) return;
      onClose();
      try {
        await patchNoteApi(sessionUserId, note.id, patch);
        onChanged();
      } catch (e) {
        Alert.alert(t('notes.options.errorTitle'), e instanceof Error ? e.message : String(e));
      }
    },
    [note, onClose, onChanged, sessionUserId, t]
  );

  const confirmDelete = useCallback(() => {
    if (!note) return;
    const noteId = note.id;
    onClose();
    const runDelete = async () => {
      try {
        await deleteProfileNoteApi(sessionUserId, noteId);
        onChanged();
      } catch (e) {
        Alert.alert(t('notes.options.errorTitle'), e instanceof Error ? e.message : String(e));
      }
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(t('notes.delete.message'))) void runDelete();
      return;
    }
    Alert.alert(t('notes.delete.title'), t('notes.delete.message'), [
      { text: t('notes.cancel'), style: 'cancel' },
      { text: t('notes.delete.action'), style: 'destructive', onPress: () => void runDelete() },
    ]);
  }, [note, onClose, onChanged, sessionUserId, t]);

  if (!note) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('notes.cancel')} />
      <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: theme.borderSubtle }]}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
          {t('notes.options.title')}
        </Text>

        <Pressable
          style={({ pressed }) => [styles.rowBtn, rowSurface, pressed && { backgroundColor: theme.listRowPressed }]}
          onPress={() => void runPatch({ isPinned: !note.isPinned })}
        >
          {note.isPinned ? (
            <PinOff size={20} color={theme.icon} strokeWidth={2} />
          ) : (
            <Pin size={20} color={theme.icon} strokeWidth={2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {note.isPinned ? t('notes.unpin.action') : t('notes.pin.action')}
          </Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.rowBtn, rowSurface, pressed && { backgroundColor: theme.listRowPressed }]}
          onPress={() => void runPatch({ isArchived: !note.isArchived })}
        >
          {note.isArchived ? (
            <ArchiveRestore size={20} color={theme.icon} strokeWidth={2} />
          ) : (
            <Archive size={20} color={theme.icon} strokeWidth={2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {note.isArchived ? t('notes.unarchive.action') : t('notes.archive.action')}
          </Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [
            styles.rowBtn,
            { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
            pressed && { opacity: 0.9 },
          ]}
          onPress={confirmDelete}
        >
          <Trash2 size={20} color={theme.error} strokeWidth={2} />
          <Text style={[styles.rowLabel, { color: theme.error }]}>{t('notes.delete.action')}</Text>
        </Pressable>

        <Pressable
          style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
          onPress={onClose}
        >
          <Text style={[styles.cancelTxt, { color: theme.textMuted }]}>{t('notes.cancel')}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing['2xl'],
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.sm,
    maxWidth: 480,
    alignSelf: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: spacing.xs,
    letterSpacing: -0.2,
  },
  rowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  rowLabel: { fontSize: 15, fontWeight: '700' },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: spacing.xs,
  },
  cancelTxt: { fontSize: 14, fontWeight: '700' },
});
