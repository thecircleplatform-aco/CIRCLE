import * as Clipboard from 'expo-clipboard';
import { Check, Copy } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { resendVerificationEmail } from '../../lib/authApi';
import { loadStoredAuth } from '../../lib/circleSession';

type Props = {
  visible: boolean;
  circleId: string;
  displayName: string;
  onContinue: () => void;
};

export function CircleIdSuccessModal({ visible, circleId, displayName, onContinue }: Props) {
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

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.checkWrap}>
            <Check color="#fff" size={36} strokeWidth={3} />
          </View>
          <Text style={styles.title}>Welcome to Circle</Text>
          <Text style={styles.sub}>
            Hi {displayName.trim() || 'there'} — your account is ready. We sent a verification link to
            your email.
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
              <Text style={styles.copyBtnText}>Copied</Text>
            ) : (
              <>
                <Copy color="#e0e7ff" size={18} />
                <Text style={[styles.copyBtnText, { marginLeft: 8 }]}>Copy Circle ID</Text>
              </>
            )}
          </Pressable>

          <Pressable style={styles.continueBtn} onPress={onContinue}>
            <Text style={styles.continueText}>Continue to Circle</Text>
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 26,
    alignItems: 'center',
    ...Platform.select({
      web: {
        boxShadow: '0 32px 90px rgba(0,0,0,0.35)',
      },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 24,
        elevation: 16,
      },
    }),
  },
  checkWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#22c55e',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  sub: {
    marginTop: 10,
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 21,
    fontWeight: '500',
  },
  idLabel: {
    marginTop: 22,
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  idBox: {
    marginTop: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.25)',
  },
  idText: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 2.4,
    color: '#312e81',
    fontVariant: ['tabular-nums'],
  },
  idHint: {
    marginTop: 10,
    fontSize: 12,
    color: '#94a3b8',
    textAlign: 'center',
    fontWeight: '500',
  },
  copyBtn: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#5E5CE6',
  },
  copyBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 15,
  },
  continueBtn: {
    marginTop: 14,
    paddingVertical: 14,
    width: '100%',
    alignItems: 'center',
  },
  continueText: {
    color: '#5E5CE6',
    fontWeight: '800',
    fontSize: 16,
  },
  resendWrap: {
    marginTop: 8,
    paddingVertical: 10,
    minHeight: 36,
    justifyContent: 'center',
  },
  resendText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});
