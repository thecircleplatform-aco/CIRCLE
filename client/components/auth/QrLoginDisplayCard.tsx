import React, { useMemo } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  value: string;
  size: number;
  loading?: boolean;
  loadingLabel?: string;
  ribbonLabel?: string;
  footerLabel?: string;
};

export function QrLoginDisplayCard({
  value,
  size,
  loading = false,
  loadingLabel,
  ribbonLabel,
  footerLabel,
}: Props) {
  const { theme } = useShellTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const logoSize = Math.round(size * 0.2);
  const logoMargin = Math.max(6, Math.round(size * 0.03));

  return (
    <View style={styles.box}>
      {ribbonLabel ? (
        <View style={[styles.ribbon, { backgroundColor: theme.accent }]}>
          <Text style={[styles.ribbonText, { color: theme.accentFg }]} numberOfLines={1}>
            {ribbonLabel}
          </Text>
        </View>
      ) : null}

      <View
        style={[
          styles.qrWrap,
          {
            borderColor: `${theme.accent}55`,
            ...(Platform.OS === 'web'
              ? { boxShadow: `0 0 0 1px ${theme.accent}33, 0 14px 36px rgba(15, 23, 42, 0.12)` }
              : {}),
          },
        ]}
      >
        {loading ? (
          <View style={[styles.loading, { width: size, height: size }]}>
            <ActivityIndicator color={theme.accent} size="large" />
            {loadingLabel ? <Text style={styles.loadingText}>{loadingLabel}</Text> : null}
          </View>
        ) : value ? (
          <QRCode
            value={value}
            size={size}
            backgroundColor="#ffffff"
            color="#0f172a"
            ecl="H"
            logo={require('../../assets/icon.png')}
            logoSize={logoSize}
            logoBackgroundColor="#ffffff"
            logoMargin={logoMargin}
            logoBorderRadius={12}
          />
        ) : (
          <View style={[styles.loading, { width: size, height: size }]}>
            <Text style={styles.loadingText}>{loadingLabel ?? '—'}</Text>
          </View>
        )}
      </View>

      {footerLabel ? <Text style={styles.footer}>{footerLabel}</Text> : null}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    box: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: theme.border,
      backgroundColor: theme.surface,
      padding: 14,
      alignItems: 'stretch',
      gap: 12,
      overflow: 'hidden',
    },
    ribbon: {
      marginHorizontal: -14,
      marginTop: -14,
      paddingVertical: 10,
      paddingHorizontal: 14,
      alignItems: 'center',
    },
    ribbonText: {
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.6,
      textTransform: 'uppercase',
    },
    qrWrap: {
      alignSelf: 'center',
      padding: 12,
      backgroundColor: '#fff',
      borderRadius: 16,
      borderWidth: 1.5,
    },
    loading: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
    },
    loadingText: {
      color: theme.textMuted,
      fontWeight: '600',
      fontSize: 13,
    },
    footer: {
      textAlign: 'center',
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
    },
  });
}
