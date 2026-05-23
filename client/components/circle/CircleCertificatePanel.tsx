import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCertificateInfo } from '../../lib/circleSpacesApi';
import { CircleCertificateCard } from './CircleCertificateLetter';
import CircleCertificateLetterModal from './CircleCertificateLetter';

type Props = {
  circleTitle: string;
  certificate: CircleCertificateInfo | null;
  ageRestriction?: string;
  securityLevel?: string;
};

export default function CircleCertificatePanel({
  circleTitle,
  certificate,
  ageRestriction,
  securityLevel,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const [modalOpen, setModalOpen] = useState(false);

  if (!certificate || certificate.status === 'revoked') {
    return (
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
        <Text style={[styles.kicker, { color: theme.textSecondary }]}>
          {t('explore.circles.tabs.certificate')}
        </Text>
        <Text style={[styles.empty, { color: theme.textMuted }]}>
          {certificate?.status === 'revoked'
            ? t('explore.circles.certificate.revoked')
            : t('explore.circles.certificate.empty')}
        </Text>
      </View>
    );
  }

  if (certificate.status === 'pending') {
    return (
      <View style={[styles.card, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
        <Text style={[styles.kicker, { color: theme.accent }]}>
          {t('explore.circles.tabs.certificate')}
        </Text>
        <Text style={[styles.pendingTitle, { color: theme.text }]}>
          {t('explore.circles.certificate.pendingBanner')}
        </Text>
        <Text style={[styles.pendingSub, { color: theme.textMuted }]}>
          {t('explore.circles.certificate.pendingHint')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <CircleCertificateCard
        circleTitle={circleTitle}
        certificate={certificate}
        ageRestriction={ageRestriction}
        securityLevel={securityLevel}
        onExpand={() => setModalOpen(true)}
      />
      <CircleCertificateLetterModal
        visible={modalOpen}
        onClose={() => setModalOpen(false)}
        circleTitle={circleTitle}
        certificate={certificate}
        ageRestriction={ageRestriction}
        securityLevel={securityLevel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    marginBottom: 12,
    gap: 8,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  empty: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  pendingTitle: { fontSize: 15, fontWeight: '800', lineHeight: 21 },
  pendingSub: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
});
