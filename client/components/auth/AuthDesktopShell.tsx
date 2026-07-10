import React from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AuthMarketingPane } from './AuthMarketingPane';
import { isStudioPreviewMobileFrame } from '../../lib/studioPreviewRuntime';

const SPLIT_MIN_WIDTH = 900;

type Props = {
  children: React.ReactNode;
  variant?: 'consumer' | 'admin';
};

/** Full-width split layout on desktop web; pass-through on mobile. */
export function AuthDesktopShell({ children, variant = 'consumer' }: Props) {
  const { width } = useWindowDimensions();
  const isWideDesktop =
    Platform.OS === 'web' && width >= SPLIT_MIN_WIDTH && !isStudioPreviewMobileFrame();

  if (!isWideDesktop) {
    return <>{children}</>;
  }

  return (
    <View style={styles.root}>
      <View style={styles.heroPane}>
        <AuthMarketingPane variant={variant} />
      </View>
      <View style={styles.formPane}>{children}</View>
    </View>
  );
}

export const authDesktopColumnStyle = Platform.OS === 'web'
  ? ({ width: '100%' as const, alignSelf: 'stretch' as const })
  : {};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    flexDirection: 'row',
    minHeight: '100%',
  },
  heroPane: {
    flex: 1,
    minWidth: 340,
    maxWidth: 480,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: 'rgba(148, 163, 184, 0.35)',
    overflow: 'hidden',
  },
  formPane: {
    flex: 1.45,
    minWidth: 420,
    overflow: 'hidden',
  },
});
