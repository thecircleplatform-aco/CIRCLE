import { CameraView, useCameraPermissions } from 'expo-camera';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { redeemQrLogin, type AuthSuccess } from '../../lib/authApi';
import { parseQrChallengeId } from '../../lib/qrLoginPayload';
import { QrScanFrame } from './QrScanFrame';

type Props = {
  onCancel: () => void;
  onSuccess: (auth: AuthSuccess) => void;
};

function mapRedeemError(msg: string, t: (key: string) => string): string {
  if (msg === 'qr_expired') return t('auth.qrLogin.error.expired');
  if (msg === 'qr_used') return t('auth.qrLogin.error.used');
  if (msg === 'qr_not_found') return t('auth.qrLogin.error.notFound');
  if (msg === 'rate_limited') return t('auth.qrLogin.error.rateLimited');
  return msg;
}

export default function QrLoginMobileScanner({ onSuccess }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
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
        Alert.alert(t('auth.qrLogin.alertTitle'), mapRedeemError(msg, t));
      } finally {
        setBusy(false);
      }
    },
    [onSuccess, t]
  );

  const onBarcodeScanned = useCallback(
    (scanningResult: { data: string }) => {
      if (busy || doneRef.current) return;
      const id = parseQrChallengeId(scanningResult.data);
      if (id) void runRedeem(id);
      else Alert.alert(t('auth.qrLogin.alertTitle'), t('auth.qrLogin.invalidCode'));
    },
    [busy, runRedeem, t]
  );

  const submitPaste = useCallback(() => {
    const id = parseQrChallengeId(paste);
    if (!id) {
      Alert.alert(t('auth.qrLogin.alertTitle'), t('auth.qrLogin.invalidPaste'));
      return;
    }
    void runRedeem(id);
  }, [paste, runRedeem, t]);

  if (!permission?.granted) {
    return (
      <View style={styles.pad}>
        <Text style={styles.hint}>{t('auth.qrLogin.cameraNeeded')}</Text>
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
          onPress={() => void requestPermission()}
        >
          <Text style={styles.primaryText}>{t('auth.qrLogin.allowCamera')}</Text>
        </Pressable>
        <Text style={styles.miniLabel}>{t('auth.qrLogin.pasteLabel')}</Text>
        <TextInput
          value={paste}
          onChangeText={setPaste}
          style={styles.input}
          placeholder={t('auth.qrLogin.pastePlaceholder')}
          placeholderTextColor={theme.placeholder}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
        />
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && { opacity: 0.88 }]}
          onPress={() => void submitPaste()}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color={theme.accentFg} /> : <Text style={styles.primaryText}>{t('auth.qrLogin.continue')}</Text>}
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={styles.nativeScanner}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerEnabled
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={onBarcodeScanned}
        />
        <View style={styles.nativeDim} pointerEvents="none" />
        <View style={styles.nativeFrameWrap} pointerEvents="none">
          <QrScanFrame color="#f8fafc" size={220} />
          <Text style={styles.nativeHint}>{t('auth.qrLogin.cameraHint')}</Text>
        </View>
        {busy ? (
          <View style={styles.busyWrap}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.busyText}>{t('auth.qrLogin.scanning')}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.pad}>
        <Text style={styles.miniLabel}>{t('auth.qrLogin.pasteLabel')}</Text>
        <TextInput
          value={paste}
          onChangeText={setPaste}
          style={styles.input}
          placeholder={t('auth.qrLogin.pastePlaceholder')}
          placeholderTextColor={theme.placeholder}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
        />
        <Pressable
          style={({ pressed }) => [styles.primaryBtn, (pressed || busy) && { opacity: 0.88 }]}
          onPress={() => void submitPaste()}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color={theme.accentFg} /> : <Text style={styles.primaryText}>{t('auth.qrLogin.continue')}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    flex: { gap: 0 },
    pad: { paddingTop: 12, gap: 10 },
    hint: { fontWeight: '600', fontSize: 14, lineHeight: 20, color: theme.textSecondary },
    miniLabel: { fontWeight: '800', fontSize: 12, color: theme.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
    input: {
      borderWidth: 1,
      borderRadius: 12,
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      color: theme.text,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontWeight: '600',
      fontSize: 15,
    },
    primaryBtn: {
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 14,
      backgroundColor: theme.accent,
      minHeight: 48,
    },
    primaryText: { fontWeight: '800', fontSize: 15, color: theme.accentFg },
    nativeScanner: {
      minHeight: 320,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: '#0f172a',
      position: 'relative',
    },
    nativeDim: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(15, 23, 42, 0.28)',
    },
    nativeFrameWrap: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      paddingBottom: 24,
    },
    nativeHint: {
      color: '#f8fafc',
      fontWeight: '800',
      fontSize: 14,
      textAlign: 'center',
      textShadowColor: 'rgba(0,0,0,0.65)',
      textShadowRadius: 8,
      paddingHorizontal: 20,
    },
    busyWrap: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    busyText: { color: '#f8fafc', fontWeight: '800', fontSize: 14 },
  });
}
