import { MonitorSmartphone, QrCode, RotateCcw, Smartphone, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  pollDesktopQrLoginPairing,
  requestDesktopQrLoginPairing,
  type AuthSuccess,
} from '../../lib/authApi';
import { buildQrLoginPayload } from '../../lib/qrLoginPayload';
import { QrLoginDisplayCard } from './QrLoginDisplayCard';
import QrLoginMobileScanner from './QrLoginMobileScanner';

type Props = {
  onCancel: () => void;
  onSuccess: (auth: AuthSuccess) => void;
};

const STEPS_DESKTOP = [
  { key: 'auth.qrLogin.desktop.step1', Icon: Smartphone },
  { key: 'auth.qrLogin.desktop.step2', Icon: QrCode },
  { key: 'auth.qrLogin.desktop.step3', Icon: MonitorSmartphone },
] as const;

export default function QrLoginEntryPanel({ onCancel, onSuccess }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const { width } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isWideWeb = isWeb && width >= 520;
  const styles = useMemo(() => makeStyles(theme, isWideWeb), [theme, isWideWeb]);

  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loadingPairing, setLoadingPairing] = useState(isWeb);
  const [polling, setPolling] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const doneRef = useRef(false);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const qrPayload = useMemo(
    () => (challengeId ? buildQrLoginPayload(challengeId) : ''),
    [challengeId]
  );

  const qrSize = useMemo(
    () => Math.max(220, Math.min(Math.floor(width - (isWideWeb ? 120 : 80)), isWideWeb ? 300 : 280)),
    [width, isWideWeb]
  );

  const secondsLeft = useMemo(() => {
    if (!expiresAt) return 0;
    return Math.max(0, Math.floor((expiresAt - nowTick) / 1000));
  }, [expiresAt, nowTick]);

  const mapPollError = useCallback(
    (msg: string): string => {
      if (msg === 'qr_expired') return t('auth.qrLogin.error.expired');
      if (msg === 'qr_used') return t('auth.qrLogin.error.used');
      if (msg === 'qr_not_found') return t('auth.qrLogin.error.notFound');
      if (msg === 'not_found' || /HTTP 404/i.test(msg)) return t('auth.qrLogin.error.serverNotReady');
      if (msg === 'rate_limited') return t('auth.qrLogin.error.rateLimited');
      if (msg === 'network_unreachable') return t('auth.qrLogin.error.networkDesktop');
      return msg;
    },
    [t]
  );

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setPolling(false);
  }, []);

  const startPairing = useCallback(async () => {
    if (!isWeb || doneRef.current) return;
    setLoadingPairing(true);
    setInlineError(null);
    try {
      const out = await requestDesktopQrLoginPairing();
      setChallengeId(out.challengeId);
      setExpiresAt(out.expiresAt);
      setNowTick(Date.now());
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setInlineError(mapPollError(msg));
    } finally {
      setLoadingPairing(false);
    }
  }, [isWeb, mapPollError]);

  const pollOnce = useCallback(async () => {
    if (!challengeId || doneRef.current) return;
    setPolling(true);
    try {
      const out = await pollDesktopQrLoginPairing(challengeId);
      if (out.pending) {
        setExpiresAt(out.expiresAt);
        return;
      }
      doneRef.current = true;
      stopPolling();
      onSuccess(out);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'qr_expired') {
        stopPolling();
        setInlineError(mapPollError(msg));
        setChallengeId(null);
      return;
      }
      setInlineError(mapPollError(msg));
    } finally {
      setPolling(false);
    }
  }, [challengeId, mapPollError, onSuccess, stopPolling]);

  useEffect(() => {
    if (!isWeb) return;
    void startPairing();
    return () => stopPolling();
  }, [isWeb, startPairing, stopPolling]);

  useEffect(() => {
    if (!isWeb || !challengeId || doneRef.current) return undefined;
    void pollOnce();
    pollTimerRef.current = setInterval(() => {
      void pollOnce();
    }, 2000);
    return () => stopPolling();
  }, [challengeId, isWeb, pollOnce, stopPolling]);

  useEffect(() => {
    if (!expiresAt || secondsLeft <= 0) return undefined;
    const tick = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [expiresAt, secondsLeft]);

  useEffect(() => {
    if (!isWeb || !expiresAt || secondsLeft > 0 || loadingPairing) return;
    stopPolling();
    setInlineError(t('auth.qrLogin.error.expired'));
  }, [expiresAt, isWeb, loadingPairing, secondsLeft, stopPolling, t]);

  const stepsBlock = (
    <View style={styles.steps}>
      {STEPS_DESKTOP.map(({ key, Icon }, index) => (
        <View key={key} style={styles.stepRow}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepNum}>{index + 1}</Text>
          </View>
          <Icon size={16} color={theme.accent} style={styles.stepIcon} />
          <Text style={styles.stepText}>{t(key)}</Text>
        </View>
      ))}
    </View>
  );

  const desktopBody = (
    <>
      {stepsBlock}
      <QrLoginDisplayCard
        value={qrPayload}
        size={qrSize}
        loading={loadingPairing}
        loadingLabel={t('auth.qrLogin.preparing')}
        ribbonLabel={t('auth.qrLogin.desktop.ribbon')}
        footerLabel={
          challengeId && secondsLeft > 0
            ? t('auth.qrLogin.desktop.expires').replace('{seconds}', String(secondsLeft))
            : t('auth.qrLogin.desktop.waiting')
        }
      />
      {polling ? (
        <View style={styles.waitingRow}>
          <ActivityIndicator color={theme.accent} size="small" />
          <Text style={styles.waitingText}>{t('auth.qrLogin.desktop.polling')}</Text>
        </View>
      ) : null}
      {inlineError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{inlineError}</Text>
        </View>
      ) : null}
      <Pressable
        style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.88 }]}
        onPress={() => void startPairing()}
        disabled={loadingPairing}
      >
        <RotateCcw size={16} color={theme.accent} />
        <Text style={styles.secondaryBtnText}>{t('auth.qrLogin.desktop.refresh')}</Text>
      </Pressable>
    </>
  );

  return (
    <View style={styles.overlay}>
      {isWideWeb ? (
        <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={t('auth.cancel')} />
      ) : null}

      <View style={styles.sheet}>
        <View style={styles.topBar}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.75 }]} onPress={onCancel}>
          <X size={22} color={theme.icon} />
          </Pressable>
          <View style={styles.titleWrap}>
            <Text style={styles.title}>{t('auth.qrLogin.desktop.title')}</Text>
            <Text style={styles.subtitle}>{t('auth.qrLogin.desktop.sub')}</Text>
          </View>
          <View style={styles.spacer} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {isWeb ? desktopBody : <QrLoginMobileScanner onCancel={onCancel} onSuccess={onSuccess} />}
        </ScrollView>
        </View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme'], isWideWeb: boolean) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: isWideWeb ? 'transparent' : theme.bg,
      justifyContent: isWideWeb ? 'center' : 'flex-start',
      alignItems: isWideWeb ? 'center' : 'stretch',
      padding: isWideWeb ? 20 : 0,
    },
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(15, 23, 42, 0.58)',
    },
    sheet: {
      flex: isWideWeb ? undefined : 1,
      width: isWideWeb ? '100%' : undefined,
      maxWidth: isWideWeb ? 480 : undefined,
      maxHeight: isWideWeb ? '92%' : undefined,
      backgroundColor: theme.surface,
      borderRadius: isWideWeb ? 20 : 0,
      overflow: 'hidden',
      borderWidth: isWideWeb ? StyleSheet.hairlineWidth : 0,
      borderColor: theme.border,
      ...Platform.select({
        web: isWideWeb ? { boxShadow: '0 24px 64px rgba(15, 23, 42, 0.22)' } : {},
        default: {},
      }),
    },
  topBar: {
    flexDirection: 'row',
      alignItems: 'flex-start',
    borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      paddingVertical: 10,
    paddingHorizontal: 8,
      backgroundColor: theme.surface,
  },
  iconBtn: { padding: 10, borderRadius: 8 },
    titleWrap: { flex: 1, paddingTop: 4, gap: 4 },
    title: { textAlign: 'center', fontWeight: '900', fontSize: 18, color: theme.text, letterSpacing: -0.3 },
    subtitle: {
      textAlign: 'center',
      fontWeight: '500',
      fontSize: 13,
      color: theme.textSecondary,
      lineHeight: 18,
      paddingHorizontal: 8,
    },
  spacer: { width: 42 },
    scroll: { flex: isWideWeb ? undefined : 1 },
    scrollContent: { padding: 18, gap: 14, paddingBottom: 24, alignItems: 'stretch' },
    steps: {
      gap: 8,
      padding: 14,
      borderRadius: 14,
      backgroundColor: theme.accentSoft,
    borderWidth: 1,
      borderColor: theme.border,
    },
    stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepBadge: {
      width: 22,
      height: 22,
      borderRadius: 999,
      backgroundColor: theme.accent,
    alignItems: 'center',
    justifyContent: 'center',
    },
    stepNum: { color: theme.accentFg, fontWeight: '900', fontSize: 11 },
    stepIcon: { marginLeft: -2 },
    stepText: { flex: 1, color: theme.textSecondary, fontWeight: '600', fontSize: 13, lineHeight: 18 },
    waitingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    waitingText: { color: theme.textMuted, fontWeight: '600', fontSize: 13 },
    errorBanner: {
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: theme.errorBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.errorBorder,
    },
    errorBannerText: { color: theme.errorText, fontWeight: '600', fontSize: 13, lineHeight: 18 },
    secondaryBtn: {
      flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
      gap: 8,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      paddingVertical: 12,
      backgroundColor: theme.inputBg,
    },
    secondaryBtnText: { color: theme.accent, fontWeight: '800', fontSize: 14 },
  });
}
