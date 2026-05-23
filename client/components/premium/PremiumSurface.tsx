import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { premiumSurfaceStyle, profileSpace } from '../../lib/premium/profileTokens';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  glow?: boolean;
  padded?: boolean;
};

export default function PremiumSurface({ children, style, glow = false, padded = false }: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={[styles.root, premiumSurfaceStyle(theme, { glow }), padded && styles.padded, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    overflow: 'hidden',
  },
  padded: {
    padding: profileSpace.md,
  },
});
