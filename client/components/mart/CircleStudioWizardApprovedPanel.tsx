import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Compass, Share2 } from 'lucide-react-native';

import { CircleCertificateCard } from '../circle/CircleCertificateLetter';
import CircleCertificateLetterModal from '../circle/CircleCertificateLetter';
import { publicCircleHandleLabel, publicCircleHubShareLink } from '../../lib/circleShareLink';
import { ensureSession } from '../../lib/circleSession';
import { fetchCircleContext, type CircleCertificateInfo } from '../../lib/circleSpacesApi';
import type { PublicCircleWizardState } from '../../lib/circleStudioPublicWizard';

type Props = {
  state: PublicCircleWizardState;
  darkMode?: boolean;
  onOpenInExplore?: (slug: string) => void;
};

function mapWizardSafetyToAge(safety: PublicCircleWizardState['safety']): string {
  if (safety === '18plus') return '18+';
  if (safety === 'mature') return 'Mature';
  return 'none';
}

export function CircleStudioWizardApprovedPanel({ state, darkMode = false, onOpenInExplore }: Props) {
  const muted = darkMode ? '#c4b59a' : '#6b5b45';
  const linkBg = darkMode ? 'rgba(255,255,255,0.06)' : 'rgba(36,129,204,0.08)';
  const linkInk = '#2481CC';
  const frame = darkMode ? '#c9a227' : '#b8860b';
  const ink = darkMode ? '#f5ead8' : '#3d2f1f';

  const handle = publicCircleHandleLabel(state.slug);
  const shareUrl = useMemo(() => publicCircleHubShareLink(state.slug), [state.slug]);
  const [certificate, setCertificate] = useState<CircleCertificateInfo | null>(state.certificate ?? null);
  const [loadingCert, setLoadingCert] = useState(!state.certificate && Boolean(state.circleId));
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (state.certificate) {
      setCertificate(state.certificate);
      setLoadingCert(false);
      return;
    }
    const circleId = state.circleId;
    if (!circleId) return;
    let cancelled = false;
    void (async () => {
      setLoadingCert(true);
      try {
        const s = await ensureSession();
        const ctx = await fetchCircleContext(s.userId, circleId);
        if (!cancelled) setCertificate(ctx.certificate ?? null);
      } catch {
        if (!cancelled) setCertificate(null);
      } finally {
        if (!cancelled) setLoadingCert(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state.certificate, state.circleId]);

  const sharePayload = useMemo(
    () =>
      [
        `${state.name} is now a public Circle on Circle.`,
        handle,
        certificate?.letterPreview ? certificate.letterPreview : '',
        '',
        'View Circle:',
        shareUrl,
        '',
        'Issued by ACO Network · Circle Platform',
      ]
        .filter(Boolean)
        .join('\n'),
    [certificate?.letterPreview, handle, shareUrl, state.name]
  );

  const openCircleInExplore = useCallback(() => {
    if (onOpenInExplore) {
      onOpenInExplore(state.slug);
      return;
    }
    Alert.alert('Circle link', 'Open Explore to view your public Circle.');
  }, [onOpenInExplore, state.slug]);

  const onShare = useCallback(async () => {
    try {
      await Share.share({
        message: sharePayload,
        url: Platform.OS === 'ios' ? shareUrl : undefined,
        title: `${state.name} · Circle certificate`,
      });
    } catch {
      await Clipboard.setStringAsync(sharePayload);
      Alert.alert('Share', 'Certificate text copied to clipboard.');
    }
  }, [sharePayload, shareUrl, state.name]);

  const onCopyLink = useCallback(async () => {
    await Clipboard.setStringAsync(shareUrl);
    Alert.alert('Copied', 'Circle link copied — ready to share.');
  }, [shareUrl]);

  return (
    <View style={styles.shell}>
      {loadingCert ? (
        <ActivityIndicator color={frame} style={styles.loader} />
      ) : certificate && certificate.status === 'approved' ? (
        <>
          <CircleCertificateCard
            circleTitle={state.name}
            certificate={certificate}
            ageRestriction={mapWizardSafetyToAge(state.safety)}
            securityLevel={state.ghostEnabled ? 'verified' : 'standard'}
            onExpand={() => setModalOpen(true)}
          />
          <CircleCertificateLetterModal
            visible={modalOpen}
            onClose={() => setModalOpen(false)}
            circleTitle={state.name}
            certificate={certificate}
            ageRestriction={mapWizardSafetyToAge(state.safety)}
            securityLevel={state.ghostEnabled ? 'verified' : 'standard'}
          />
        </>
      ) : (
        <Text style={[styles.fallback, { color: muted }]}>
          Certificate is being prepared. Open your Circle in Explore to view the official letter.
        </Text>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${handle} in Explore`}
        onPress={openCircleInExplore}
        onLongPress={() => void onCopyLink()}
        style={({ pressed }) => [
          styles.linkRow,
          { backgroundColor: linkBg, opacity: pressed ? 0.88 : 1 },
        ]}
      >
        <Compass size={18} color={linkInk} strokeWidth={2.2} />
        <View style={styles.linkMeta}>
          <Text style={[styles.linkTitle, { color: linkInk }]} numberOfLines={1}>
            {handle}
          </Text>
          <Text style={[styles.linkSub, { color: muted }]} numberOfLines={1}>
            Open in Explore
          </Text>
        </View>
      </Pressable>
      <Text style={[styles.linkHint, { color: muted }]}>Tap to open in Explore · long-press to copy link</Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Share Circle certificate"
        onPress={() => void onShare()}
        style={({ pressed }) => [
          styles.shareBtn,
          { borderColor: frame, opacity: pressed ? 0.9 : 1 },
        ]}
      >
        <Share2 size={18} color={frame} strokeWidth={2.2} />
        <Text style={[styles.shareLabel, { color: ink }]}>Share certificate</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { gap: 10, alignSelf: 'stretch' },
  loader: { marginVertical: 16 },
  fallback: {
    fontSize: 12.5,
    lineHeight: 18.5,
    fontWeight: '500',
    textAlign: 'center',
    paddingVertical: 8,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignSelf: 'stretch',
  },
  linkMeta: { flex: 1, minWidth: 0, gap: 1 },
  linkTitle: { fontSize: 14, fontWeight: '800' },
  linkSub: { fontSize: 11.5, fontWeight: '600' },
  linkHint: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: -4,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 11,
    alignSelf: 'stretch',
  },
  shareLabel: { fontSize: 14, fontWeight: '800' },
});
