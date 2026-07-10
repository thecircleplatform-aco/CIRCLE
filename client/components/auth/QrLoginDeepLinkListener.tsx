import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MonitorSmartphone, X } from 'lucide-react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { approveDesktopQrLoginPairing } from '../../lib/authApi';
import { parseQrChallengeId } from '../../lib/qrLoginPayload';

type Props = {
  userId: string | null | undefined;
};

function mapApproveError(msg: string, t: (key: string) => string): string {
  if (msg === 'qr_expired') return t('auth.qrLogin.error.expired');
  if (msg === 'qr_used') return t('auth.qrLogin.error.used');
  if (msg === 'qr_not_found') return t('auth.qrLogin.error.notFound');
  if (msg === 'rate_limited') return t('auth.qrLogin.error.rateLimited');
  return msg;
}

export function QrLoginDeepLinkListener({ userId }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleUrl = useCallback((url: string | null) => {
    if (!url) return;
    const id = parseQrChallengeId(url);
    if (id) setChallengeId(id);
  }, []);

  useEffect(() => {
    void Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', (event) => handleUrl(event.url));
    return () => sub.remove();
  }, [handleUrl]);

  const dismiss = useCallback(() => {
    if (!busy) setChallengeId(null);
  }, [busy]);

  const confirm = useCallback(async () => {
    if (!challengeId || !userId || busy) return;
    setBusy(true);
    try {
      await approveDesktopQrLoginPairing(userId, challengeId);
      setChallengeId(null);
      if (Platform.OS === 'web') {
        window.alert(t('auth.qrLogin.approve.success'));
      } else {
        Alert.alert(t('auth.qrLogin.approve.successTitle'), t('auth.qrLogin.approve.success'));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      Alert.alert(t('auth.qrLogin.alertTitle'), mapApproveError(msg, t));
    } finally {
      setBusy(false);
    }
  }, [busy, challengeId, t, userId]);

  return (
    <Modal visible={challengeId != null} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Pressable style={styles.closeBtn} onPress={dismiss} disabled={busy}>
            <X size={20} color={theme.icon} />
          </Pressable>
          <View style={styles.iconWrap}>
            <MonitorSmartphone size={28} color={theme.accent} />
          </View>
          <Text style={styles.title}>{t('auth.qrLogin.approve.title')}</Text>
          <Text style={styles.body}>{t('auth.qrLogin.approve.body')}</Text>
          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.85 }]}
              onPress={dismiss}
              disabled={busy}
            >
              <Text style={styles.cancelText}>{t('auth.cancel')}</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.confirmBtn, (pressed || busy) && { opacity: 0.88 }]}
              onPress={() => void confirm()}
              disabled={busy || !userId}
            >
              <Text style={styles.confirmText}>
                {busy ? t('auth.qrLogin.approve.confirming') : t('auth.qrLogin.approve.confirm')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.55)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    card: {
      width: '100%',
      maxWidth: 400,
      borderRadius: 18,
      backgroundColor: theme.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      padding: 20,
      alignItems: 'center',
      gap: 10,
    },
    closeBtn: { position: 'absolute', top: 10, right: 10, padding: 8 },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: theme.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    title: { fontSize: 18, fontWeight: '900', color: theme.text, textAlign: 'center' },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: theme.textSecondary,
      textAlign: 'center',
      fontWeight: '500',
    },
    actions: { flexDirection: 'row', gap: 10, marginTop: 8, width: '100%' },
    cancelBtn: {
      flex: 1,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      paddingVertical: 13,
      alignItems: 'center',
      backgroundColor: theme.inputBg,
    },
    cancelText: { fontWeight: '800', color: theme.textSecondary, fontSize: 14 },
    confirmBtn: {
      flex: 1,
      borderRadius: 12,
      paddingVertical: 13,
      alignItems: 'center',
      backgroundColor: theme.accent,
    },
    confirmText: { fontWeight: '800', color: theme.accentFg, fontSize: 14 },
  });
}
