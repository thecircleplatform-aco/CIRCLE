import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import FeatureHintBanner from '../components/guide/hints/FeatureHintBanner';
import {
  dismissFeatureHint,
  pickNextFeatureHint,
  type FeatureHint,
} from '../lib/guide/featureHints';
import { recordFeatureUsed } from '../lib/guide/guideStorage';
import type { FeatureUsageKey } from '../lib/guide/guideTypes';
import { useShellTheme } from './ShellThemeContext';

type GuideContextValue = {
  openGuide: () => void;
  markFeatureUsed: (key: FeatureUsageKey) => void;
  setGuideOpenHandler: (fn: (() => void) | null) => void;
};

const GuideContext = createContext<GuideContextValue | null>(null);

export function GuideProvider({ children }: { children: React.ReactNode }) {
  const { theme } = useShellTheme();
  const [hint, setHint] = useState<FeatureHint | null>(null);
  const [guideOpenHandler, setGuideOpenHandlerState] = useState<(() => void) | null>(null);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      void pickNextFeatureHint().then((h) => {
        if (alive) setHint(h);
      });
    }, 12_000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const markFeatureUsed = useCallback((key: FeatureUsageKey) => {
    void recordFeatureUsed(key);
    setHint((current) => (current?.featureKey === key ? null : current));
  }, []);

  const setGuideOpenHandler = useCallback((fn: (() => void) | null) => {
    setGuideOpenHandlerState(() => fn);
  }, []);

  const openGuide = useCallback(() => {
    guideOpenHandler?.();
  }, [guideOpenHandler]);

  const dismiss = useCallback(async () => {
    if (hint) await dismissFeatureHint(hint.id);
    setHint(null);
  }, [hint]);

  const value = useMemo(
    () => ({ openGuide, markFeatureUsed, setGuideOpenHandler }),
    [markFeatureUsed, openGuide, setGuideOpenHandler]
  );

  return (
    <GuideContext.Provider value={value}>
      <View style={styles.flex}>{children}</View>
      {hint ? (
        <View style={styles.hintOverlay} pointerEvents="box-none">
          <FeatureHintBanner
            hint={hint}
            theme={theme}
            onDismiss={() => void dismiss()}
            onLearnMore={guideOpenHandler ? openGuide : undefined}
          />
        </View>
      ) : null}
    </GuideContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hintOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 88,
    zIndex: 50,
  },
});

export function useGuide(): GuideContextValue {
  const ctx = useContext(GuideContext);
  if (!ctx) {
    return {
      openGuide: () => {},
      markFeatureUsed: () => {},
      setGuideOpenHandler: () => {},
    };
  }
  return ctx;
}
