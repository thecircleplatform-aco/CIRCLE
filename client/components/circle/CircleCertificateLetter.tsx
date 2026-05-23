import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCertificateInfo } from '../../lib/circleSpacesApi';

const PARCHMENT = '#faf6ed';
const PARCHMENT_DEEP = '#f3ead8';
const INK = '#1c1917';
const INK_MUTED = '#57534e';
const GOLD = '#9a6700';
const GOLD_LIGHT = '#d4a017';
const NAVY = '#1e3a5f';
const SEAL_BG = '#1e3a5f';
const SEAL_RING = '#d4a017';

type CertFrameProps = {
  circleTitle: string;
  certificate: CircleCertificateInfo;
  ageRestriction?: string;
  securityLevel?: string;
  compact?: boolean;
};

function formatDate(ts: number | null | undefined): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

function formatAge(age: string | undefined): string {
  const a = (age || 'none').trim();
  if (a === 'none') return 'All ages';
  return a;
}

function formatSecurity(sec: string | undefined): string {
  const s = (sec || 'standard').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function CertificateSeal({ size = 72 }: { size?: number }) {
  return (
    <View style={[certStyles.sealOuter, { width: size, height: size, borderRadius: size / 2 }]}>
      <View style={[certStyles.sealInner, { width: size - 10, height: size - 10, borderRadius: (size - 10) / 2 }]}>
        <Text style={[certStyles.sealAco, { fontSize: size * 0.22 }]}>ACO</Text>
        <Text style={[certStyles.sealCircle, { fontSize: size * 0.11 }]}>CIRCLE</Text>
      </View>
    </View>
  );
}

function CertificateDocument({ circleTitle, certificate, ageRestriction, securityLevel, compact }: CertFrameProps) {
  const { t } = useAppUiLocale();
  const plat = certificate.platformLiabilityPct;
  const admin = certificate.adminLiabilityPct;
  const hashShort = certificate.signatureHash
    ? `${certificate.signatureHash.slice(0, 14)}…${certificate.signatureHash.slice(-10)}`
    : '—';
  const approved = formatDate(certificate.approvedAt);

  return (
    <View style={certStyles.doc}>
      <View style={certStyles.outerFrame}>
        <View style={[certStyles.innerFrame, { padding: compact ? 12 : 20 }]}>
          <Text style={certStyles.watermark} pointerEvents="none">
            ACO
          </Text>

          <View style={certStyles.headerBlock}>
            <Text style={certStyles.eyebrow}>ACO Network · Circle Platform</Text>
            <Text style={[certStyles.certTitle, compact && { fontSize: 16 }]}>Certificate of Authorization</Text>
            <View style={certStyles.ornamentRow}>
              <View style={certStyles.ornamentLine} />
              <View style={certStyles.ornamentDiamond} />
              <View style={certStyles.ornamentLine} />
            </View>
          </View>

          <View style={certStyles.licenseBox}>
            <Text style={certStyles.licenseLabel}>License No.</Text>
            <Text style={certStyles.licenseValue} selectable>
              {certificate.licenseNumber || '—'}
            </Text>
          </View>

          <Text style={certStyles.bodyLead}>
            This is to certify that the public circle known as
          </Text>
          <Text style={[certStyles.circleName, compact && { fontSize: 17 }]}>{circleTitle}</Text>
          {!compact ? (
            <Text style={certStyles.bodyText}>
              {t('explore.circles.certificate.bodyIntro')
                .replace('{circle}', circleTitle)
                .replace('{license}', certificate.licenseNumber || '—')}
            </Text>
          ) : null}

          <View style={certStyles.metaGrid}>
            <View style={certStyles.metaCell}>
              <Text style={certStyles.metaLabel}>Approved</Text>
              <Text style={certStyles.metaValue}>{approved}</Text>
            </View>
            <View style={certStyles.metaCell}>
              <Text style={certStyles.metaLabel}>Age policy</Text>
              <Text style={certStyles.metaValue}>{formatAge(ageRestriction)}</Text>
            </View>
            <View style={certStyles.metaCell}>
              <Text style={certStyles.metaLabel}>Security</Text>
              <Text style={certStyles.metaValue}>{formatSecurity(securityLevel)}</Text>
            </View>
          </View>

          <Text style={certStyles.issuedBy}>
            {t('explore.circles.certificate.bodyIssuedBy').replace('{issuer}', certificate.issuedBy)}
          </Text>

          <View style={certStyles.liabilityRow}>
            <View style={certStyles.liabilityCell}>
              <Text style={certStyles.liabilityPct}>{plat}%</Text>
              <Text style={certStyles.liabilityWho}>Circle platform</Text>
            </View>
            <View style={certStyles.liabilityDivider} />
            <View style={certStyles.liabilityCell}>
              <Text style={certStyles.liabilityPct}>{admin}%</Text>
              <Text style={certStyles.liabilityWho}>Circle administrators</Text>
            </View>
          </View>
          <Text style={certStyles.liabilityNote}>
            {t('explore.circles.certificate.bodyLiability')
              .replace('{platform}', String(plat))
              .replace('{admin}', String(admin))}
          </Text>

          <View style={certStyles.footerRow}>
            <View style={certStyles.signCol}>
              <Text style={certStyles.signName}>{certificate.signedByFounder}</Text>
              <View style={certStyles.signLine} />
              <Text style={certStyles.signRole}>{t('explore.circles.certificate.founderRole')}</Text>
            </View>
            {!compact ? <CertificateSeal size={compact ? 56 : 80} /> : null}
            <View style={certStyles.signCol}>
              <Text style={certStyles.signName}>{certificate.signedByCofounder}</Text>
              <View style={certStyles.signLine} />
              <Text style={certStyles.signRole}>{t('explore.circles.certificate.cofounderRole')}</Text>
            </View>
          </View>

          {compact ? (
            <View style={certStyles.compactSealRow}>
              <CertificateSeal size={52} />
            </View>
          ) : null}

          <View style={certStyles.digitalBlock}>
            <Text style={certStyles.digitalLabel}>Digital signature (SHA-256)</Text>
            <Text style={certStyles.digitalHash} selectable>
              {hashShort}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

type CardProps = CertFrameProps & {
  onExpand?: () => void;
};

export function CircleCertificateCard({
  circleTitle,
  certificate,
  ageRestriction,
  securityLevel,
  onExpand,
}: CardProps) {
  const { t } = useAppUiLocale();

  return (
    <Pressable
      onPress={onExpand}
      disabled={!onExpand}
      style={({ pressed }) => [certStyles.cardWrap, pressed && onExpand && { opacity: 0.94 }]}
      accessibilityRole="button"
      accessibilityLabel={t('explore.circles.certificate.viewLetter')}
    >
      <CertificateDocument
        circleTitle={circleTitle}
        certificate={certificate}
        ageRestriction={ageRestriction}
        securityLevel={securityLevel}
        compact
      />
      {onExpand ? (
        <Text style={certStyles.tapHint}>{t('explore.circles.certificate.viewLetter')}</Text>
      ) : null}
    </Pressable>
  );
}

type ModalProps = {
  visible: boolean;
  onClose: () => void;
  circleTitle: string;
  certificate: CircleCertificateInfo;
  ageRestriction?: string;
  securityLevel?: string;
};

export default function CircleCertificateLetterModal({
  visible,
  onClose,
  circleTitle,
  certificate,
  ageRestriction,
  securityLevel,
}: ModalProps) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[certStyles.modalRoot, { backgroundColor: theme.bg }]}>
        <View style={[certStyles.modalHeader, { borderBottomColor: theme.border }]}>
          <Text style={[certStyles.modalTitle, { color: theme.text }]}>
            {t('explore.circles.certificate.letterTitle')}
          </Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={{ color: theme.accent, fontWeight: '700' }}>{t('explore.circles.certificate.close')}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={certStyles.letterPad} showsVerticalScrollIndicator={false}>
          <CertificateDocument
            circleTitle={circleTitle}
            certificate={certificate}
            ageRestriction={ageRestriction}
            securityLevel={securityLevel}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const certStyles = StyleSheet.create({
  cardWrap: {
    marginBottom: 12,
    gap: 8,
  },
  tapHint: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: GOLD,
    letterSpacing: 0.2,
  },
  doc: {
    borderRadius: 4,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 12,
      },
      android: { elevation: 6 },
      default: {},
    }),
  },
  outerFrame: {
    padding: 5,
    backgroundColor: NAVY,
    borderRadius: 4,
  },
  innerFrame: {
    backgroundColor: PARCHMENT,
    borderWidth: 2,
    borderColor: GOLD_LIGHT,
    borderRadius: 2,
    gap: 10,
    overflow: 'hidden',
  },
  watermark: {
    position: 'absolute',
    top: '28%',
    left: '18%',
    right: '18%',
    textAlign: 'center',
    fontSize: 88,
    fontWeight: '900',
    color: 'rgba(154, 103, 0, 0.06)',
    letterSpacing: 8,
  },
  headerBlock: { alignItems: 'center', gap: 6, zIndex: 1 },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    color: NAVY,
  },
  certTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: INK,
    textAlign: 'center',
  },
  ornamentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '72%',
    marginTop: 4,
  },
  ornamentLine: { flex: 1, height: 1, backgroundColor: GOLD },
  ornamentDiamond: {
    width: 6,
    height: 6,
    backgroundColor: GOLD,
    transform: [{ rotate: '45deg' }],
  },
  licenseBox: {
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: GOLD,
    backgroundColor: PARCHMENT_DEEP,
    gap: 2,
    zIndex: 1,
  },
  licenseLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: INK_MUTED,
    textAlign: 'center',
  },
  licenseValue: {
    fontSize: 13,
    fontWeight: '800',
    color: NAVY,
    textAlign: 'center',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    letterSpacing: 0.5,
  },
  bodyLead: {
    fontSize: 13,
    lineHeight: 20,
    color: INK_MUTED,
    textAlign: 'center',
    fontStyle: 'italic',
    zIndex: 1,
  },
  circleName: {
    fontSize: 22,
    fontWeight: '800',
    color: INK,
    textAlign: 'center',
    letterSpacing: -0.3,
    zIndex: 1,
  },
  bodyText: {
    fontSize: 12,
    lineHeight: 18,
    color: INK,
    textAlign: 'center',
    zIndex: 1,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    zIndex: 1,
  },
  metaCell: {
    minWidth: 88,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: PARCHMENT_DEEP,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(154, 103, 0, 0.35)',
    alignItems: 'center',
    gap: 2,
  },
  metaLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: INK_MUTED,
  },
  metaValue: {
    fontSize: 11,
    fontWeight: '700',
    color: INK,
    textAlign: 'center',
  },
  issuedBy: {
    fontSize: 11,
    fontWeight: '600',
    color: INK_MUTED,
    textAlign: 'center',
    zIndex: 1,
  },
  liabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: GOLD,
    backgroundColor: PARCHMENT_DEEP,
    zIndex: 1,
  },
  liabilityCell: { flex: 1, paddingVertical: 10, alignItems: 'center', gap: 2 },
  liabilityDivider: { width: 1, alignSelf: 'stretch', backgroundColor: GOLD },
  liabilityPct: { fontSize: 18, fontWeight: '800', color: NAVY },
  liabilityWho: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase', color: INK_MUTED },
  liabilityNote: {
    fontSize: 10,
    lineHeight: 14,
    color: INK_MUTED,
    textAlign: 'center',
    zIndex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
    zIndex: 1,
  },
  signCol: { flex: 1, gap: 4, minWidth: 0 },
  signName: { fontSize: 12, fontWeight: '800', color: INK },
  signLine: { borderBottomWidth: 1, borderBottomColor: INK, opacity: 0.65 },
  signRole: { fontSize: 9, fontWeight: '600', color: INK_MUTED },
  compactSealRow: { alignItems: 'center', marginTop: 4, zIndex: 1 },
  sealOuter: {
    borderWidth: 3,
    borderColor: SEAL_RING,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(212, 160, 23, 0.15)',
  },
  sealInner: {
    backgroundColor: SEAL_BG,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  sealAco: { color: '#fef3c7', fontWeight: '900', letterSpacing: 1 },
  sealCircle: { color: GOLD_LIGHT, fontWeight: '800', letterSpacing: 2 },
  digitalBlock: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(28, 25, 23, 0.2)',
    alignItems: 'center',
    gap: 4,
    zIndex: 1,
  },
  digitalLabel: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: INK_MUTED,
  },
  digitalHash: {
    fontSize: 10,
    fontWeight: '600',
    color: NAVY,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  modalRoot: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  letterPad: { padding: 16, paddingBottom: 40 },
});
