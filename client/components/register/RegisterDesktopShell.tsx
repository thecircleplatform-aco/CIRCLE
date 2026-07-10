import React, { createContext, useContext, useMemo } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { RegisterDesktopHero } from './RegisterDesktopHero';

const SPLIT_MIN_WIDTH = 900;

type StepInfo = { id: number; title: string; description: string };

type ShellContextValue = { isWideDesktop: boolean };

const ShellContext = createContext<ShellContextValue>({ isWideDesktop: false });

export { SPLIT_MIN_WIDTH };

export function useRegisterWideLayout(): boolean {
  return useContext(ShellContext).isWideDesktop;
}

type Props = {
  children: React.ReactNode;
  currentStep: number;
  steps: StepInfo[];
};

/** Full-width split layout on desktop web; narrow column on mobile. */
export function RegisterDesktopShell({ children, currentStep, steps }: Props) {
  const { width } = useWindowDimensions();
  const isWideDesktop = Platform.OS === 'web' && width >= SPLIT_MIN_WIDTH;

  const ctx = useMemo(() => ({ isWideDesktop }), [isWideDesktop]);

  if (!isWideDesktop) {
    return <ShellContext.Provider value={ctx}>{children}</ShellContext.Provider>;
  }

  return (
    <ShellContext.Provider value={ctx}>
      <View style={styles.root}>
        <View style={styles.heroPane}>
          <RegisterDesktopHero currentStep={currentStep} steps={steps} />
        </View>
        <View style={styles.formPane}>{children}</View>
      </View>
    </ShellContext.Provider>
  );
}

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
