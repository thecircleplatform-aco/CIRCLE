import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import CircleBootSplash from '../../CircleBootSplash';
import type { ShellMode } from '../../../lib/shellTheme';
import { pickSplashMessage, type SplashState } from '../../../src/web/splash/splashTypes';

export type { SplashState };

type Props = {
  state: SplashState;
  colorMode?: ShellMode;
  visible?: boolean;
  statusText?: string;
  showLoader?: boolean;
  showVersionFooter?: boolean;
};

/**
 * Web boot / reconnect overlay — same canvas as native `CircleBootSplash`, plus status copy.
 */
export default function SplashSystem({
  state,
  colorMode = 'dark',
  visible = true,
  statusText,
  showLoader = true,
  showVersionFooter = true,
}: Props) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 3200);
    return () => clearInterval(id);
  }, [state]);

  const message = statusText ?? pickSplashMessage(state, tick);

  if (!visible) return null;

  return (
    <Animated.View
      entering={FadeIn.duration(280)}
      exiting={FadeOut.duration(240)}
      style={styles.wrap}
      pointerEvents="auto"
    >
      <CircleBootSplash
        mode={colorMode}
        statusText={message}
        showProgress={showLoader && state !== 'offline'}
        showVersion={showVersionFooter}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
});
