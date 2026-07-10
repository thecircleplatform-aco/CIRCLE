import React from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BRAND_APP_ICON } from '../../lib/brandAssets';

export function RegisterBrandFooter() {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Image source={BRAND_APP_ICON} style={styles.icon} resizeMode="contain" />
        <View>
          <Text style={styles.title}>Circle Platform</Text>
          <Text style={styles.tagline}>Interest-based communities</Text>
        </View>
      </View>
      <Text style={styles.legal}>Secure · ACO Ghost Protection · Community-first</Text>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    wrap: {
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: Platform.OS === 'web' ? 4 : 8,
      gap: 6,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    icon: {
      width: 28,
      height: 28,
      borderRadius: 7,
    },
    title: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.2,
    },
    tagline: {
      fontSize: 11,
      fontWeight: '600',
      color: theme.textSecondary,
    },
    legal: {
      fontSize: 10,
      fontWeight: '500',
      color: theme.textMuted,
      textAlign: 'center',
    },
  });
}
