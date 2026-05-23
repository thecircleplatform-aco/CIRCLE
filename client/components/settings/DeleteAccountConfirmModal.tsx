import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const CONFIRM_TOKEN = 'DELETE';

type Props = {
  visible: boolean;
  busy?: boolean;
  onClose: () => void;
  onConfirmDelete: () => void | Promise<void>;
};

export default function DeleteAccountConfirmModal({
  visible,
  busy,
  onClose,
  onConfirmDelete,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState('');

  const reset = useCallback(() => {
    setStep(0);
    setTyped('');
  }, []);

  const handleClose = useCallback(() => {
    if (busy) return;
    reset();
    onClose();
  }, [busy, onClose, reset]);

  const steps = [
    { title: t('settings.deleteStep1Title'), body: t('settings.deleteStep1Body') },
    { title: t('settings.deleteStep2Title'), body: t('settings.deleteStep2Body') },
    { title: t('settings.deleteStep3Title'), body: t('settings.deleteStep3Body') },
  ] as const;

  const isLast = step >= steps.length;
  const canFinalDelete =
    isLast && typed.trim().toUpperCase() === CONFIRM_TOKEN && !busy;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} disabled={busy} />
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {!isLast ? (
              <>
                <Text style={[styles.stepTag, { color: theme.accent }]}>
                  {t('settings.deleteStepProgress')
                    .replace('{current}', String(step + 1))
                    .replace('{total}', String(steps.length))}
                </Text>
                <Text style={[styles.title, { color: theme.text }]}>{steps[step]!.title}</Text>
                <Text style={[styles.body, { color: theme.textMuted }]}>{steps[step]!.body}</Text>
              </>
            ) : (
              <>
                <Text style={[styles.title, { color: theme.settingsDestructive }]}>
                  {t('settings.deleteStepFinalTitle')}
                </Text>
                <Text style={[styles.body, { color: theme.textMuted }]}>
                  {t('settings.deleteStepFinalBody')}
                </Text>
                <TextInput
                  value={typed}
                  onChangeText={setTyped}
                  placeholder={CONFIRM_TOKEN}
                  placeholderTextColor={theme.placeholder}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  editable={!busy}
                  style={[
                    styles.input,
                    {
                      color: theme.text,
                      borderColor: theme.borderSubtle,
                      backgroundColor: theme.inputBg,
                    },
                  ]}
                />
              </>
            )}
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              onPress={handleClose}
              disabled={busy}
              style={({ pressed }) => [
                styles.btn,
                styles.btnSecondary,
                { borderColor: theme.border, backgroundColor: theme.surface2 },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={[styles.btnSecondaryTxt, { color: theme.text }]}>
                {t('settings.deleteStay')}
              </Text>
            </Pressable>
            {!isLast ? (
              <Pressable
                onPress={() => setStep((s) => s + 1)}
                disabled={busy}
                style={({ pressed }) => [
                  styles.btn,
                  { backgroundColor: theme.accent },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Text style={styles.btnPrimaryTxt}>{t('settings.deleteContinue')}</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void Promise.resolve(onConfirmDelete())}
                disabled={!canFinalDelete}
                style={({ pressed }) => [
                  styles.btn,
                  { backgroundColor: '#dc2626', opacity: canFinalDelete ? (pressed ? 0.9 : 1) : 0.45 },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnPrimaryTxt}>{t('settings.deleteAccountConfirm')}</Text>
                )}
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: '82%',
    overflow: 'hidden',
  },
  scroll: { maxHeight: 360 },
  scrollContent: { padding: 20, gap: 12 },
  stepTag: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  input: {
    marginTop: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 2,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    paddingTop: 0,
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnSecondary: { borderWidth: StyleSheet.hairlineWidth },
  btnPrimaryTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
  btnSecondaryTxt: { fontSize: 15, fontWeight: '700' },
});
