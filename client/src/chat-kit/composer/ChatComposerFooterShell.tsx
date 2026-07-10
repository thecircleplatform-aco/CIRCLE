import React, { useCallback, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { BlurChrome } from '../../../components/ui/BlurChrome';
import { webBackdropBlurCss } from '../../../lib/webVisualSafe';

/** Telegram-style footer frost (~8px backdrop blur + ~20% white veil). */
const FROST_BLUR_INTENSITY = 24;

type Props = {
  darkMode: boolean;
  accessoryDocked: boolean;
  dockedSurfaceColor: string;
  bottomInset?: number;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onLayout?: (e: LayoutChangeEvent) => void;
  pointerEvents?: 'box-none' | 'auto' | 'none';
};

/** Frosted footer chrome — minimal Telegram-like glass over chat wallpaper. */
export function ChatComposerFooterShell({
  darkMode,
  accessoryDocked,
  dockedSurfaceColor,
  bottomInset = 0,
  children,
  style,
  onLayout,
  pointerEvents = 'box-none',
}: Props) {
  const [contentHeight, setContentHeight] = useState(0);

  const onShellLayout = useCallback(
    (e: LayoutChangeEvent) => {
      onLayout?.(e);
    },
    [onLayout]
  );

  const onContentLayout = useCallback((e: LayoutChangeEvent) => {
    setContentHeight(e.nativeEvent.layout.height);
  }, []);

  return (
    <View style={[styles.shell, style]} onLayout={onShellLayout} pointerEvents={pointerEvents}>
      {accessoryDocked ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: dockedSurfaceColor }]} />
      ) : contentHeight > 0 ? (
        <View
          pointerEvents="none"
          style={[styles.frostStrip, { height: contentHeight, bottom: bottomInset }]}
        >
          {Platform.OS === 'web' ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                darkMode ? styles.webTintDark : styles.webTintLight,
                webBackdropBlurCss(8),
              ]}
            />
          ) : (
            <>
              <BlurChrome
                intensity={FROST_BLUR_INTENSITY}
                tint="default"
                {...(Platform.OS === 'android'
                  ? { experimentalBlurMethod: 'dimezisBlurView' as const }
                  : {})}
                style={StyleSheet.absoluteFill}
              />
              <View
                style={[StyleSheet.absoluteFill, darkMode ? styles.tintDark : styles.tintLight]}
              />
            </>
          )}
        </View>
      ) : null}
      <View
        pointerEvents="box-none"
        style={[styles.content, bottomInset > 0 && { paddingBottom: bottomInset }]}
        onLayout={onContentLayout}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    overflow: 'visible',
  },
  frostStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  content: {
    width: '100%',
  },
  tintLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  tintDark: {
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
  },
  webTintLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  webTintDark: {
    backgroundColor: 'rgba(0, 0, 0, 0.14)',
  },
});
