import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { ArrowLeft, Download, LogOut, MonitorSmartphone, QrCode, RotateCcw, Share2, Trash2 } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import QrLoginEntryPanel from '../../components/auth/QrLoginEntryPanel';
import { SegmentTabs } from '../../components/SegmentTabs';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { AuthSuccess } from '../../lib/authApi';
import { createQrLoginChallenge } from '../../lib/accountCenterApi';
import { circleApiBaseUrl } from '../../lib/circleApiEnv';

type DevicesSection = 'qr' | 'sessions';

type SessionRow = { id: string; createdAt: number; expiresAt: number };

type Props = {
  onBack: () => void;
  userId: string;
  sessions: SessionRow[];
  loadingSessions: boolean;
  currentSessionId: string | null;
  onReloadSessions: () => void;
  onLogoutAllDevices: () => Promise<void>;
  onRevokeSession: (sessionId: string) => Promise<void>;
  /** Persist QR redeem auth on this device (same as Sign-in QR flow). */
  onApplyQrScannerAuth?: (auth: AuthSuccess) => Promise<void>;
};

function formatDate(ts: number): string {
  if (!ts) return 'Unknown';
  return new Date(ts).toLocaleString();
}

const QR_EXPORT_SCALE = 3;

type QrSvgRef = {
  toDataURL?: (
    cb: (b64: string) => void,
    opts?: { width?: number; height?: number }
  ) => void;
};

function captureQrPngBase64(
  ref: React.MutableRefObject<QrSvgRef | null>,
  displaySize: number
): Promise<string | null> {
  return new Promise((resolve) => {
    const node = ref.current;
    if (!node?.toDataURL) {
      resolve(null);
      return;
    }
    const w = Math.round(displaySize * QR_EXPORT_SCALE);
    node.toDataURL((b64: string) => resolve(b64?.length ? b64 : null), { width: w, height: w });
  });
}

export default function DevicesSessionsScreen({
  onBack,
  userId,
  sessions,
  loadingSessions,
  currentSessionId,
  onReloadSessions,
  onLogoutAllDevices,
  onRevokeSession,
  onApplyQrScannerAuth,
}: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const { width: winW, height: winH } = useWindowDimensions();
  const [section, setSection] = useState<DevicesSection>('qr');
  const [scanOpen, setScanOpen] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const qrSvgRef = useRef<QrSvgRef | null>(null);

  const qrPayload = useMemo(() => {
    if (!challengeId) return '';
    return `circle://qr-login?c=${encodeURIComponent(challengeId)}`;
  }, [challengeId]);

  const secondsLeft = useMemo(() => {
    if (!expiresAt) return 0;
    return Math.max(0, Math.floor((expiresAt - nowTick) / 1000));
  }, [expiresAt, nowTick]);

  const qrSize = useMemo(
    () => Math.max(200, Math.min(Math.floor(winW - 40), Platform.OS === 'web' ? 380 : 400)),
    [winW]
  );

  useEffect(() => {
    if (!expiresAt || secondsLeft <= 0) return undefined;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt, secondsLeft]);

  const startQr = useCallback(async () => {
    setQrBusy(true);
    try {
      const out = await createQrLoginChallenge(userId);
      setChallengeId(out.challengeId);
      setExpiresAt(out.expiresAt);
      setNowTick(Date.now());
    } catch (e) {
      Alert.alert('Devices', e instanceof Error ? e.message : String(e));
    } finally {
      setQrBusy(false);
    }
  }, [userId]);

  useEffect(() => {
    if (section !== 'qr') return;
    void startQr();
  }, [section, startQr]);

  const regenerate = useCallback(() => {
    void startQr();
  }, [startQr]);

  const onSaveQrToDevice = useCallback(async () => {
    if (exportBusy || !challengeId) return;
    setExportBusy(true);
    try {
      const b64 = await captureQrPngBase64(qrSvgRef, qrSize);
      if (!b64) {
        Alert.alert('Save', 'Could not capture the QR code. Try again.');
        return;
      }
      if (Platform.OS === 'web') {
        if (typeof document === 'undefined') return;
        const a = document.createElement('a');
        a.href = `data:image/png;base64,${b64}`;
        a.download = 'circle-login-qr.png';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        Alert.alert('Saved', 'Your browser should download the PNG.');
        return;
      }
      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        Alert.alert('Save', 'Storage is not available on this device.');
        return;
      }
      const uri = `${cacheDir}circle-login-qr.png`;
      await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
      const MediaLibrary = await import('expo-media-library');
      const perm = await MediaLibrary.requestPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert('Photos', 'Allow photo library access to save the QR code.');
        return;
      }
      await MediaLibrary.createAssetAsync(uri);
      Alert.alert('Saved', 'QR code saved to your photo library.');
    } catch (e) {
      Alert.alert('Save', e instanceof Error ? e.message : String(e));
    } finally {
      setExportBusy(false);
    }
  }, [challengeId, exportBusy, qrSize]);

  const onShareQr = useCallback(async () => {
    if (exportBusy || !challengeId || !qrPayload) return;
    setExportBusy(true);
    try {
      const b64 = await captureQrPngBase64(qrSvgRef, qrSize);
      if (!b64) {
        Alert.alert('Share', 'Could not prepare the QR image.');
        return;
      }
      if (Platform.OS === 'web') {
        const blob = await fetch(`data:image/png;base64,${b64}`).then((r) => r.blob());
        const file = new File([blob], 'circle-login-qr.png', { type: 'image/png' });
        const nav = typeof navigator !== 'undefined' ? navigator : undefined;
        if (nav?.share && nav.canShare?.({ files: [file] })) {
          await nav.share({
            files: [file],
            text: 'Scan this Circle code on your other device (expires soon).',
          });
          return;
        }
        if (nav?.share) {
          await nav.share({
            text: `Circle login: ${qrPayload}`,
            title: 'Circle login',
          });
          return;
        }
        await Share.share({ message: qrPayload, title: 'Circle login' });
        return;
      }
      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        await Share.share({ message: qrPayload });
        return;
      }
      const uri = `${cacheDir}circle-login-qr-share.png`;
      await FileSystem.writeAsStringAsync(uri, b64, { encoding: FileSystem.EncodingType.Base64 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle: 'Share Circle login QR',
        });
      } else {
        await Share.share({ url: uri, message: qrPayload });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/abort|cancel|dismiss/i.test(msg)) {
        Alert.alert('Share', msg);
      }
    } finally {
      setExportBusy(false);
    }
  }, [challengeId, exportBusy, qrPayload, qrSize]);

  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Devices', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmRevoke = (s: SessionRow) => {
    const isThis = s.id === currentSessionId;
    Alert.alert(
      isThis ? 'Sign out this device?' : 'Unlink session?',
      isThis
        ? 'You will need to sign in again on this device.'
        : 'This will sign out that device from your account.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isThis ? 'Sign out' : 'Unlink',
          style: isThis ? 'destructive' : 'default',
          onPress: () =>
            void run(`revoke-${s.id}`, async () => {
              await onRevokeSession(s.id);
            }),
        },
      ]
    );
  };

  const cardStyle = [styles.card, { borderColor: theme.border, backgroundColor: theme.surface2 }];

  const webPressableExtras =
    Platform.OS === 'web'
      ? ({
          cursor: 'pointer' as const,
          userSelect: 'none' as const,
        } satisfies Record<string, unknown>)
      : null;

  const qrSaveStripeBg = dark ? 'rgba(52, 211, 153, 0.1)' : '#ecfdf5';

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable
          style={({ pressed }) => [styles.iconBtn, webPressableExtras, pressed && { opacity: 0.7 }]}
          onPress={onBack}
        >
          <ArrowLeft pointerEvents="none" size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Devices & sessions</Text>
        <View style={styles.spacer} />
      </View>

      <View
        style={[styles.sectionMenuRail, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}
      >
        <SegmentTabs<DevicesSection>
          variant="brand"
          compact
          value={section}
          options={[
            { key: 'qr', label: 'QR sign-in' },
            { key: 'sessions', label: 'Sessions' },
          ]}
          onChange={setSection}
        />
      </View>

      <ScrollView
        style={section === 'qr' ? styles.scrollFlex : undefined}
        contentContainerStyle={
          section === 'qr'
            ? [styles.qrFullScrollContent, { minHeight: Math.max(winH - 152, 480) }]
            : styles.content
        }
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={section !== 'qr'}
      >
        {section === 'qr' ? (
          <View style={styles.qrFullPane}>
            <Text style={[styles.blockTitle, { color: theme.text }]}>Log in on another device</Text>
            <Text style={[styles.blockHint, { color: theme.textMuted }]}>
              On the device that is not signed in, choose “Log in with QR” and scan this code. One-time link; it
              expires in a few minutes.
            </Text>
            <View
              style={[
                styles.qrBox,
                {
                  borderColor: theme.borderSubtle,
                  backgroundColor: theme.surface,
                },
              ]}
            >
              {qrBusy || !challengeId ? (
                <View style={styles.qrLoading}>
                  <ActivityIndicator color={theme.accent} />
                  <Text style={[styles.sessionMeta, { color: theme.textMuted }]}>Preparing code…</Text>
                </View>
              ) : (
                <>
                  <View style={[styles.qrBrandRibbon, { backgroundColor: theme.accent }]}>
                    <Text style={[styles.qrBrandRibbonText, { color: theme.accentFg }]} numberOfLines={1}>
                      Circle · one-time login
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.qrSvgWrap,
                      {
                        borderColor: `${theme.accent}55`,
                        ...(Platform.OS === 'web'
                          ? { boxShadow: `0 0 0 1px ${theme.accent}33, 0 14px 36px rgba(15, 23, 42, 0.12)` }
                          : {}),
                      },
                    ]}
                  >
                    <QRCode
                      value={qrPayload}
                      size={qrSize}
                      backgroundColor="#ffffff"
                      color="#0f172a"
                      ecl="H"
                      getRef={(c) => {
                        qrSvgRef.current = c;
                      }}
                      logo={require('../../assets/icon.png')}
                      logoSize={Math.round(qrSize * 0.2)}
                      logoBackgroundColor="#ffffff"
                      logoMargin={Math.max(6, Math.round(qrSize * 0.03))}
                      logoBorderRadius={12}
                    />
                  </View>
                  <Text style={[styles.monoHint, { color: theme.textSecondary }]} selectable>
                    {circleApiBaseUrl()}/… · expires in {secondsLeft}s
                  </Text>
                  <View style={styles.qrActionsRowCompact}>
                    <Pressable
                      style={({ pressed }) => [
                        styles.qrActionCompact,
                        webPressableExtras,
                        {
                          borderColor: theme.securityPositive,
                          backgroundColor: qrSaveStripeBg,
                          opacity: pressed || exportBusy ? 0.9 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Save QR image"
                      onPress={() => void onSaveQrToDevice()}
                      disabled={exportBusy}
                    >
                      <Download pointerEvents="none" size={16} color={theme.securityPositive} />
                      <Text style={[styles.qrActionCompactLbl, { color: theme.text }]}>Save</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.qrActionCompact,
                        styles.qrActionCompactShare,
                        webPressableExtras,
                        {
                          backgroundColor: theme.accent,
                          borderColor: theme.accent,
                          opacity: pressed || exportBusy ? 0.9 : 1,
                          ...Platform.select({
                            android: { elevation: 1 },
                            default: {},
                          }),
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Share QR"
                      onPress={() => void onShareQr()}
                      disabled={exportBusy}
                    >
                      <Share2 pointerEvents="none" size={16} color={theme.accentFg} />
                      <Text style={[styles.qrActionCompactLbl, { color: theme.accentFg }]}>Share</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.qrActionCompact,
                        webPressableExtras,
                        {
                          borderColor: theme.accentSoft,
                          backgroundColor: theme.surface2,
                          opacity: pressed ? 0.92 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Scan QR to sign in on this device"
                      onPress={() => setScanOpen(true)}
                    >
                      <QrCode pointerEvents="none" size={16} color={theme.accent} />
                      <Text style={[styles.qrActionCompactLbl, { color: theme.text }]}>Scan</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [
                        styles.qrActionCompact,
                        styles.qrActionCompactReset,
                        webPressableExtras,
                        {
                          borderColor: dark ? '#fbbf24' : '#d97706',
                          backgroundColor: dark ? 'rgba(251, 191, 36, 0.08)' : '#fffbeb',
                          opacity: pressed || exportBusy || qrBusy ? 0.9 : 1,
                        },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Reset code"
                      onPress={() => regenerate()}
                      disabled={exportBusy || qrBusy}
                    >
                      <RotateCcw
                        pointerEvents="none"
                        size={16}
                        color={dark ? '#fbbf24' : '#b45309'}
                      />
                      <Text style={[styles.qrActionCompactLbl, { color: theme.text }]}>Reset</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        ) : (
        <View style={cardStyle}>
          <View style={styles.rowBetween}>
            <Text style={[styles.blockTitle, { color: theme.text }]}>Active sessions</Text>
            <Pressable
              onPress={() => onReloadSessions()}
              hitSlop={12}
              style={({ pressed }) => [webPressableExtras, pressed && { opacity: 0.85 }]}
            >
              <Text pointerEvents="none" style={[styles.linkish, { color: theme.accent }]}>
                Refresh
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.blockHint, { color: theme.textMuted }]}>
            Each session is a signed-in device or browser. Unlink any you do not recognize.
          </Text>

          {loadingSessions ? (
            <ActivityIndicator style={{ marginVertical: 16 }} color={theme.accent} />
          ) : sessions.length === 0 ? (
            <Text style={[styles.sessionMeta, { color: theme.textMuted }]}>No active sessions.</Text>
          ) : (
            sessions.map((s) => {
              const isThis = s.id === currentSessionId;
              return (
                <View
                  key={s.id}
                  style={[styles.sessionCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}
                >
                  <View style={styles.sessionIcon}>
                    <MonitorSmartphone pointerEvents="none" size={20} color={theme.textSecondary} />
                  </View>
                  <View style={styles.sessionBody}>
                    <Text style={[styles.sessionTitle, { color: theme.text }]}>
                      {isThis ? 'This device' : 'Other session'}
                    </Text>
                    <Text style={[styles.sessionMeta, { color: theme.textMuted }]}>
                      Started {formatDate(s.createdAt)}
                    </Text>
                    <Text style={[styles.sessionMeta, { color: theme.textMuted }]}>Id {s.id.slice(0, 8)}…</Text>
                  </View>
                  <Pressable
                    accessibilityLabel={isThis ? 'Sign out this device' : 'Unlink session'}
                    style={({ pressed }) => [
                      styles.iconWarnBtn,
                      webPressableExtras,
                      pressed && { opacity: 0.85 },
                    ]}
                    onPress={() => confirmRevoke(s)}
                    disabled={!!busy}
                    hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
                  >
                    <Trash2 pointerEvents="none" size={18} color="#dc2626" />
                  </Pressable>
                </View>
              );
            })
          )}

          <Pressable
            style={({ pressed }) => [
              styles.warnBtn,
              webPressableExtras,
              (pressed || busy === 'all') && { opacity: 0.85 },
            ]}
            onPress={() =>
              Alert.alert('Log out everywhere?', 'All devices will need to sign in again.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Log out all',
                  style: 'destructive',
                  onPress: () =>
                    void run('all', async () => {
                      await onLogoutAllDevices();
                      onReloadSessions();
                    }),
                },
              ])
            }
          >
            <LogOut pointerEvents="none" size={16} color="#fecaca" />
            <Text style={styles.warnText}>Log out all devices</Text>
          </Pressable>
        </View>
        )}
      </ScrollView>

      <Modal
        visible={scanOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'fullScreen' : undefined}
        onRequestClose={() => setScanOpen(false)}
      >
        {scanOpen ? (
          <QrLoginEntryPanel
            onCancel={() => setScanOpen(false)}
            onSuccess={async (r) => {
              try {
                if (onApplyQrScannerAuth) {
                  await onApplyQrScannerAuth(r);
                } else {
                  Alert.alert(
                    'QR sign-in',
                    'Sign out, then use Sign in → Log in with QR to scan a code on this device.'
                  );
                }
              } catch (e) {
                Alert.alert('QR sign-in', e instanceof Error ? e.message : String(e));
              } finally {
                setScanOpen(false);
              }
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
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
  sectionMenuRail: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  scrollFlex: { flex: 1 },
  qrFullScrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
    gap: 12,
    justifyContent: 'center',
  },
  qrFullPane: { width: '100%', gap: 12 },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  blockTitle: { fontWeight: '800', fontSize: 15 },
  blockHint: { fontWeight: '500', fontSize: 13, lineHeight: 19 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  linkish: { fontWeight: '800', fontSize: 14 },
  qrBox: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: 14,
    alignItems: 'stretch',
    gap: 12,
    overflow: 'hidden',
  },
  qrLoading: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  qrBrandRibbon: {
    marginHorizontal: -14,
    marginTop: -14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  qrBrandRibbonText: { fontSize: 12, fontWeight: '900', letterSpacing: 0.6, textTransform: 'uppercase' },
  qrSvgWrap: {
    alignSelf: 'center',
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1.5,
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.08,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  monoHint: { fontSize: 11, fontWeight: '600', textAlign: 'center', alignSelf: 'center' },
  qrActionsRowCompact: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    justifyContent: 'space-between',
  },
  qrActionCompact: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 68,
    borderRadius: 9,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  qrActionCompactShare: {
    borderWidth: 0,
  },
  qrActionCompactReset: {
    borderStyle: 'dashed',
  },
  qrActionCompactLbl: { fontSize: 11, fontWeight: '800' },
  sessionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  sessionIcon: { width: 36, alignItems: 'center' },
  sessionBody: { flex: 1, minWidth: 0, gap: 2 },
  sessionTitle: { fontWeight: '800', fontSize: 14 },
  sessionMeta: { fontWeight: '600', fontSize: 12 },
  iconWarnBtn: {
    padding: 8,
    borderRadius: 8,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  warnBtn: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#7f1d1d',
    backgroundColor: '#450a0a',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    marginTop: 4,
  },
  warnText: { color: '#fecaca', fontWeight: '800' },
});
