import * as Clipboard from 'expo-clipboard';
import { Copy } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BRAND_MASCOT } from '../../lib/brandAssets';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resendVerificationEmail } from '../../lib/authApi';
import { loadStoredAuth } from '../../lib/circleSession';
import type { ShellTheme } from '../../lib/shellTheme';

type Props = {
  visible: boolean;
  circleId: string;
  displayName: string;
  onContinue: () => void;
};

export function CircleIdSuccessModal({ visible, circleId, displayName, onContinue }: Props) {
  const { theme } = useShellTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const [copied, setCopied] = useState(false);
  const [resending, setResending] = useState(false);

  const resend = async () => {
    setResending(true);
    try {
      const a = await loadStoredAuth();
      if (!a.accessToken || !a.userId) {
        Alert.alert('Session', 'Sign in again to resend verification.');
        return;
      }
      await resendVerificationEmail(a.accessToken);
      Alert.alert('Email sent', 'Check your inbox for a new verification link.');
    } catch (e) {
      Alert.alert('Could not resend', e instanceof Error ? e.message : String(e));
    } finally {
      setResending(false);
    }
  };

  const copyId = async () => {
    try {
      await Clipboard.setStringAsync(circleId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      Alert.alert('Copy', 'Could not copy to clipboard.');
    }
  };

  const firstName = displayName.trim().split(/\s+/)[0] || 'there';

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Image source={BRAND_MASCOT} style={styles.mascot} resizeMode="contain" accessibilityLabel="Circle mascot" />
          <Text style={styles.title}>Welcome to Circle!</Text>
          <Text style={styles.sub}>
            Hey {firstName} — your account is ready. Explore communities that match your interests. We also sent a
            verification link to your email.
          </Text>

          <Text style={styles.idLabel}>Your Circle ID</Text>
          <View style={styles.idBox}>
            <Text style={styles.idText} selectable>
              {circleId}
            </Text>
          </View>
          <Text style={styles.idHint}>Save this ID for sign-in and sharing with friends.</Text>

          <Pressable style={styles.copyBtn} onPress={() => void copyId()}>
            {copied ? (
              <Text style={styles.copyBtnText}>Copied!</Text>
            ) : (
              <>
                <Copy color={theme.textSecondary} size={18} />
                <Text style={[styles.copyBtnText, styles.copyBtnTextMuted]}>Copy Circle ID</Text>
              </>
            )}
          </Pressable>

          <Pressable style={styles.enterBtn} onPress={onContinue} accessibilityRole="button">
            <Text style={styles.enterText}>Enter Circle</Text>
          </Pressable>

          <Pressable style={styles.resendWrap} onPress={() => void resend()} disabled={resending}>
            <Text style={styles.resendText}>
              {resending ? 'Resending verification email...' : 'Resend verification email'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function makeStyles(theme: ShellTheme) {
  const idBorder = theme.mode === 'dark' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(34, 158, 217, 0.28)';
  const idText = theme.mode === 'dark' ? '#e0f2fe' : '#075985';
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: theme.mode === 'dark' ? 'rgba(0, 0, 0, 0.65)' : 'rgba(15, 23, 42, 0.45)',
      justifyContent: 'center',
      padding: 20,
    },
    sheet: {
      maxWidth: 400,
      width: '100%',
      alignSelf: 'center',
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 26,
      alignItems: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      ...Platform.select({
        web: { boxShadow: '0 24px 64px rgba(15, 23, 42, 0.12)' },
        default: {
          shadowColor: '#0f172a',
          shadowOpacity: 0.12,
          shadowRadius: 20,
          elevation: 12,
        },
      }),
    },
    mascot: {
      width: 96,
      height: 96,
      marginBottom: 12,
    },
    title: {
      fontSize: 22,
      fontWeight: '800',
      color: theme.text,
      textAlign: 'center',
      letterSpacing: -0.3,
    },
    sub: {
      marginTop: 10,
      fontSize: 14,
      color: theme.textSecondary,
      textAlign: 'center',
      lineHeight: 21,
      fontWeight: '500',
    },
    idLabel: {
      marginTop: 20,
      fontSize: 12,
      fontWeight: '700',
      color: theme.textMuted,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    idBox: {
      marginTop: 10,
      backgroundColor: theme.inputBg,
      borderRadius: 12,
      paddingVertical: 14,
      paddingHorizontal: 18,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: idBorder,
    },
    idText: {
      fontSize: 22,
      fontWeight: '800',
      letterSpacing: 2.4,
      color: idText,
      fontVariant: ['tabular-nums'],
    },
    idHint: {
      marginTop: 10,
      fontSize: 12,
      color: theme.textMuted,
      textAlign: 'center',
      fontWeight: '500',
    },
    copyBtn: {
      marginTop: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.inputBg,
      width: '100%',
    },
    copyBtnText: {
      fontWeight: '700',
      fontSize: 14,
    },
    copyBtnTextMuted: {
      color: theme.textSecondary,
    },
    enterBtn: {
      marginTop: 12,
      paddingVertical: 14,
      width: '100%',
      alignItems: 'center',
      borderRadius: 12,
      backgroundColor: theme.accent,
    },
    enterText: {
      color: theme.accentFg,
      fontWeight: '800',
      fontSize: 16,
    },
    resendWrap: {
      marginTop: 10,
      paddingVertical: 10,
      minHeight: 36,
      justifyContent: 'center',
    },
    resendText: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
      textDecorationLine: 'underline',
    },
  });
}
