import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import CircleLogo from '../CircleLogo';
import { BRANDED_HEADER_LOGO_SIZE } from '../shell/brandedHeaderTokens';
import {
  fetchPublicHomepageContent,
  trackPublicHomepageEvent,
  type PublicHomepageLink,
} from '../../lib/publicHomepageApi';
import {
  captureInstallGateTestFlagFromUrl,
  isAndroidMobileWeb,
  isIosMobileWeb,
  pickDownloadsForMobileWeb,
  promptInstallWebApp,
  shouldShowMobileWebInstallGate,
  webAppInstallPageUrl,
} from '../../lib/web/mobileWebInstallGate';
import { brand, radius, spacing, typography } from '../../src/shared/theme/tokens';

const COMPARE_ROWS = [
  {
    label: 'Security',
    native: 'Hardware-backed keys, biometrics, and app-store verified builds.',
    web: 'Browser sandbox — good for daily chat, less device access than native.',
  },
  {
    label: 'Notifications & calls',
    native: 'Full background push, native voice/video, and system integration.',
    web: 'Web push and calls work when installed; limited in a browser tab.',
  },
  {
    label: 'Performance',
    native: 'Native speed, offline cache, and optimized for your phone.',
    web: 'Fast home-screen app — lighter install, fewer store steps.',
  },
] as const;

/** Blocks mobile-browser tabs until the user installs the Circle web app or opens the native app. */
export default function MobileWebInstallGate() {
  const [visible, setVisible] = useState(false);
  const [downloads, setDownloads] = useState<PublicHomepageLink[]>([]);
  const [installHint, setInstallHint] = useState<string | null>(null);

  useLayoutEffect(() => {
    captureInstallGateTestFlagFromUrl();
    setVisible(shouldShowMobileWebInstallGate());
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    let alive = true;
    void (async () => {
      const content = await fetchPublicHomepageContent();
      if (alive) setDownloads(content.downloads);
    })();
    return () => {
      alive = false;
    };
  }, [visible]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !visible) return undefined;
    const hide = () => setVisible(false);
    window.addEventListener('appinstalled', hide);
    return () => window.removeEventListener('appinstalled', hide);
  }, [visible]);

  const { nativePrimary, nativeSecondary } = useMemo(
    () => pickDownloadsForMobileWeb(downloads),
    [downloads]
  );

  const installWebApp = useCallback(async () => {
    void trackPublicHomepageEvent('public_homepage_download_clicked');
    const outcome = await promptInstallWebApp();
    if (outcome === 'installed') {
      setVisible(false);
      return;
    }
    if (isIosMobileWeb()) {
      setInstallHint('On iPhone: tap Share → Add to Home Screen, then open Circle from your home screen.');
      return;
    }
    if (isAndroidMobileWeb()) {
      setInstallHint('Tap your browser menu (⋮) → Install app or Add to Home screen, then reopen Circle from your launcher.');
      return;
    }
    setInstallHint('Use your browser menu to install this page to your home screen, then reopen Circle from the icon.');
  }, []);

  const openNativeLink = useCallback(async (item: PublicHomepageLink) => {
    if (!item.url || item.url === '#') return;
    void trackPublicHomepageEvent('public_homepage_download_clicked');
    await Linking.openURL(item.url);
  }, []);

  const openWebInstallLink = useCallback(async () => {
    void trackPublicHomepageEvent('public_homepage_download_clicked');
    const url = webAppInstallPageUrl();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.location.href = url;
      return;
    }
    await Linking.openURL(url);
  }, []);

  if (Platform.OS !== 'web' || !visible) return null;

  return (
    <Animated.View entering={FadeIn.duration(280)} style={styles.overlay}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <View style={styles.brandRow}>
            <CircleLogo size={BRANDED_HEADER_LOGO_SIZE} strokeWidth={3.5} />
            <Text style={styles.brandText}>Circle</Text>
          </View>

          <Text style={styles.title}>Install Circle on your device</Text>
          <Text style={styles.lead}>
            You opened Circle in a mobile browser. For the best experience, install the Circle web app to your home
            screen — then reopen it from the icon.
          </Text>

          <View style={styles.compareCard}>
            <Text style={styles.compareTitle}>Native app vs web app</Text>
            <View style={styles.compareHeader}>
              <Text style={[styles.compareColHead, styles.compareNativeHead]}>Native app</Text>
              <Text style={[styles.compareColHead, styles.compareWebHead]}>Web app</Text>
            </View>
            {COMPARE_ROWS.map((row) => (
              <View key={row.label} style={styles.compareRow}>
                <Text style={styles.compareLabel}>{row.label}</Text>
                <View style={styles.compareCells}>
                  <Text style={styles.compareNative}>{row.native}</Text>
                  <Text style={styles.compareWeb}>{row.web}</Text>
                </View>
              </View>
            ))}
          </View>

          <Pressable style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]} onPress={() => void installWebApp()}>
            <Text style={styles.primaryLabel}>Install Circle web app</Text>
          </Pressable>

          {installHint ? <Text style={styles.hint}>{installHint}</Text> : null}

          <Pressable
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            onPress={() => void openWebInstallLink()}
          >
            <Text style={styles.secondaryLabel}>Open install page for this device</Text>
            <Text style={styles.linkValue} numberOfLines={1}>
              {webAppInstallPageUrl()}
            </Text>
          </Pressable>

          {nativePrimary || nativeSecondary ? (
            <View style={styles.nativeBlock}>
              <Text style={styles.nativeTitle}>Want the full native app?</Text>
              <Text style={styles.nativeBody}>
                The native app adds the highest security, background calls, and full device integration.
              </Text>
              {nativePrimary ? (
                <Pressable
                  style={({ pressed }) => [styles.nativeBtn, pressed && styles.pressed]}
                  onPress={() => void openNativeLink(nativePrimary)}
                >
                  <Text style={styles.nativeBtnLabel}>Download {nativePrimary.label}</Text>
                </Pressable>
              ) : null}
              {nativeSecondary ? (
                <Pressable
                  style={({ pressed }) => [styles.nativeLink, pressed && styles.pressed]}
                  onPress={() => void openNativeLink(nativeSecondary)}
                >
                  <Text style={styles.nativeLinkLabel}>{nativeSecondary.label}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...(Platform.OS === 'web'
      ? ({
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
        } as const)
      : StyleSheet.absoluteFillObject),
    zIndex: 10050,
    backgroundColor: '#020617',
    ...(Platform.OS === 'web'
      ? {
          paddingTop: 'max(16px, env(safe-area-inset-top))' as unknown as number,
          paddingBottom: 'max(16px, env(safe-area-inset-bottom))' as unknown as number,
        }
      : {}),
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.98)',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.2)',
    padding: spacing.xl,
    gap: spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandText: {
    color: brand.white,
    fontSize: typography.fontSize.xl,
    fontWeight: typography.fontWeight.bold,
  },
  title: {
    color: brand.white,
    fontSize: typography.fontSize['2xl'],
    fontWeight: typography.fontWeight.bold,
    lineHeight: 32,
  },
  lead: {
    color: brand.splashMuted,
    fontSize: typography.fontSize.sm,
    lineHeight: 22,
  },
  compareCard: {
    marginTop: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    padding: spacing.md,
    gap: spacing.sm,
  },
  compareTitle: {
    color: brand.white,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
  },
  compareHeader: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  compareColHead: {
    flex: 1,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  compareNativeHead: { color: '#7dd3fc' },
  compareWebHead: { color: '#c4b5fd' },
  compareRow: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.16)',
  },
  compareLabel: {
    color: '#e2e8f0',
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.semibold,
  },
  compareCells: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  compareNative: {
    flex: 1,
    color: '#cbd5e1',
    fontSize: typography.fontSize.xs,
    lineHeight: 18,
  },
  compareWeb: {
    flex: 1,
    color: '#94a3b8',
    fontSize: typography.fontSize.xs,
    lineHeight: 18,
  },
  primaryBtn: {
    marginTop: spacing.sm,
    backgroundColor: brand.blue,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  primaryLabel: {
    color: '#fff',
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.bold,
  },
  secondaryBtn: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.35)',
    padding: spacing.md,
    gap: spacing.xs,
  },
  secondaryLabel: {
    color: '#bae6fd',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  linkValue: {
    color: brand.splashMuted,
    fontSize: typography.fontSize.xs,
  },
  hint: {
    color: '#fde68a',
    fontSize: typography.fontSize.sm,
    lineHeight: 20,
  },
  nativeBlock: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.2)',
    gap: spacing.sm,
  },
  nativeTitle: {
    color: brand.white,
    fontSize: typography.fontSize.base,
    fontWeight: typography.fontWeight.semibold,
  },
  nativeBody: {
    color: brand.splashMuted,
    fontSize: typography.fontSize.sm,
    lineHeight: 20,
  },
  nativeBtn: {
    backgroundColor: 'rgba(30, 41, 59, 0.95)',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  nativeBtnLabel: {
    color: '#f8fafc',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.semibold,
  },
  nativeLink: {
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  nativeLinkLabel: {
    color: '#93c5fd',
    fontSize: typography.fontSize.sm,
    fontWeight: typography.fontWeight.medium,
  },
  pressed: { opacity: 0.82 },
});
