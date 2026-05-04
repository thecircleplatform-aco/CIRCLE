import { CameraView, useCameraPermissions } from 'expo-camera';
import { X } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { redeemQrLogin, type AuthSuccess } from '../../lib/authApi';
import { parseQrChallengeId } from '../../lib/qrLoginPayload';

type Props = {
  onCancel: () => void;
  onSuccess: (auth: AuthSuccess) => void;
};

function mapRedeemError(msg: string): string {
  if (msg === 'qr_expired') return 'This code expired. Generate a new one on your other device.';
  if (msg === 'qr_used') return 'This code was already used.';
  if (msg === 'qr_not_found') return 'Invalid code. Check the QR and try again.';
  if (msg === 'rate_limited') return 'Too many attempts. Wait a bit and try again.';
  return msg;
}

export default function QrLoginEntryPanel({ onCancel, onSuccess }: Props) {
  const { theme } = useShellTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [paste, setPaste] = useState('');
  const [busy, setBusy] = useState(false);
  const doneRef = useRef(false);

  const runRedeem = useCallback(
    async (challengeId: string) => {
      if (doneRef.current || !challengeId) return;
      setBusy(true);
      try {
        const auth = await redeemQrLogin(challengeId);
        doneRef.current = true;
        onSuccess(auth);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        Alert.alert('QR sign-in', mapRedeemError(msg));
      } finally {
        setBusy(false);
      }
    },
    [onSuccess]
  );

  const onBarcodeScanned = useCallback(
    (scanningResult: { data: string }) => {
      if (busy || doneRef.current) return;
      const id = parseQrChallengeId(scanningResult.data);
      if (id) void runRedeem(id);
      else Alert.alert('QR sign-in', 'Not a Circle login code.');
    },
    [busy, runRedeem]
  );

  const submitPaste = useCallback(() => {
    const id = parseQrChallengeId(paste);
    if (!id) {
      Alert.alert('QR sign-in', 'Paste a valid login code or URL from your other device.');
      return;
    }
    void runRedeem(id);
  }, [paste, runRedeem]);

  const pasteBlock = (
    <>
      <TextInput
        value={paste}
        onChangeText={setPaste}
        style={[styles.input, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg, color: theme.text }]}
        placeholder={Platform.OS === 'web' ? 'circle://qr-login?c=… or paste UUID' : 'Paste link or id'}
        placeholderTextColor={theme.placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
      <Pressable
        style={({ pressed }) => [
          styles.primaryBtn,
          { backgroundColor: theme.accent },
          (pressed || busy) && { opacity: 0.88 },
        ]}
        onPress={() => void submitPaste()}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator color={theme.accentFg} />
        ) : (
          <Text style={[styles.primaryText, { color: theme.accentFg }]}>Continue</Text>
        )}
      </Pressable>
    </>
  );

  return (
    <View style={[styles.overlay, { backgroundColor: theme.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: theme.border, backgroundColor: theme.surface }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.75 }]} onPress={onCancel}>
          <X size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Scan to sign in</Text>
        <View style={styles.spacer} />
      </View>

      {Platform.OS === 'web' ? (
        <View style={styles.pad}>
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Paste the URL or id from your signed-in device (Profile → Devices → Show QR code).
          </Text>
          {pasteBlock}
        </View>
      ) : !permission?.granted ? (
        <View style={styles.pad}>
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Camera access is needed to scan the QR from your other phone or tablet.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: theme.accent },
              pressed && { opacity: 0.88 },
            ]}
            onPress={() => void requestPermission()}
          >
            <Text style={[styles.primaryText, { color: theme.accentFg }]}>Allow camera</Text>
          </Pressable>
          <Text style={[styles.miniLabel, { color: theme.textMuted }]}>Or enter code manually</Text>
          {pasteBlock}
        </View>
      ) : (
        <View style={styles.flex}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerEnabled
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={onBarcodeScanned}
          />
          <View style={styles.scanHintWrap} pointerEvents="none">
            <Text style={styles.scanHint}>Point at the QR on your other device</Text>
          </View>
          {busy ? (
            <View style={styles.busyWrap}>
              <ActivityIndicator size="large" color="#fff" />
            </View>
          ) : null}
        </View>
      )}

      {Platform.OS !== 'web' && permission?.granted ? (
        <View style={[styles.pad, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
          <Text style={[styles.miniLabel, { color: theme.textMuted }]}>Or enter code manually</Text>
          {pasteBlock}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 8 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  pad: { padding: 16, gap: 12 },
  hint: { fontWeight: '600', fontSize: 14, lineHeight: 20 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontWeight: '600',
    fontSize: 15,
  },
  primaryBtn: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  primaryText: { fontWeight: '800', fontSize: 16 },
  miniLabel: { fontWeight: '700', fontSize: 12 },
  scanHintWrap: {
    position: 'absolute',
    bottom: 48,
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  scanHint: {
    color: '#f8fafc',
    fontWeight: '800',
    fontSize: 14,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 8,
  },
  busyWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
});
