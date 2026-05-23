import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { AccountPendingDeletion } from '../../lib/authApi';

type Props = {
  visible: boolean;
  pending: AccountPendingDeletion | null;
  busy?: boolean;
  onRestore: () => void;
  onSignOut: () => void;
};

export default function AccountRestoreModal({
  visible,
  pending,
  busy,
  onRestore,
  onSignOut,
}: Props) {
  const { t } = useAppUiLocale();
  const { theme } = useShellTheme();
  if (!pending) return null;

  const daysLeft = Math.max(
    1,
    Math.ceil((pending.restoreUntil - Date.now()) / (24 * 60 * 60 * 1000)),
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onSignOut}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
          <Text style={[styles.title, { color: theme.text }]}>{t('settings.restoreTitle')}</Text>
          <Text style={[styles.body, { color: theme.textMuted }]}>
            {t('settings.restoreBody')
              .replace('{name}', pending.displayName)
              .replace('{days}', String(daysLeft))}
          </Text>
          <View style={styles.actions}>
            <Pressable
              onPress={onSignOut}
              disabled={busy}
              style={({ pressed }) => [
                styles.btn,
                styles.btnSecondary,
                { borderColor: theme.border, backgroundColor: theme.surface2 },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={[styles.btnSecondaryTxt, { color: theme.text }]}>
                {t('settings.restoreSignOut')}
              </Text>
            </Pressable>
            <Pressable
              onPress={onRestore}
              disabled={busy}
              style={({ pressed }) => [
                styles.btn,
                { backgroundColor: theme.accent },
                pressed && { opacity: 0.9 },
                busy && { opacity: 0.7 },
              ]}
            >
              {busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnPrimaryTxt}>{t('settings.restoreConfirm')}</Text>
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
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 14,
  },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSecondary: { borderWidth: StyleSheet.hairlineWidth },
  btnPrimaryTxt: { color: '#fff', fontSize: 15, fontWeight: '800' },
  btnSecondaryTxt: { fontSize: 15, fontWeight: '700' },
});
