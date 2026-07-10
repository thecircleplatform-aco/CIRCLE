import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import CircleLogo from '../CircleLogo';
import { ChannelVerifiedBadge } from '../circle/ChannelVerifiedBadge';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { VerificationStarVariant } from '../../lib/verificationStarTypes';
import { CIRCLE_OFFICIAL_DISPLAY } from '../../lib/officialPublisher';

type Props = {
  displayName?: string;
  verificationVariant?: VerificationStarVariant;
  compact?: boolean;
};

export function MiniCirclePublisherRow({
  displayName = CIRCLE_OFFICIAL_DISPLAY,
  verificationVariant = 'company',
  compact = false,
}: Props) {
  const { theme } = useShellTheme();

  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <View style={[styles.logoWrap, { backgroundColor: 'rgba(34, 158, 217, 0.12)' }]}>
        <CircleLogo size={compact ? 18 : 22} />
      </View>
      <Text style={[styles.label, { color: theme.textMuted }]}>Publisher</Text>
      <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
        {displayName}
      </Text>
      <ChannelVerifiedBadge size={compact ? 14 : 16} variant={verificationVariant} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  rowCompact: {
    marginTop: 4,
  },
  logoWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  name: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '800',
  },
});
