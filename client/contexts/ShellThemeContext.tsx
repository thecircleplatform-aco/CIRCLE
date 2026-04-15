import React, { createContext, useContext, useMemo } from 'react';
import { getShellTheme, type ShellMode, type ShellTheme } from '../lib/shellTheme';

export type ShellThemeContextValue = {
  mode: ShellMode;
  theme: ShellTheme;
  toggleTheme: () => void;
  setMode: (next: ShellMode) => void;
};

const defaultValue: ShellThemeContextValue = {
  mode: 'light',
  theme: getShellTheme('light'),
  toggleTheme: () => {},
  setMode: () => {},
};

const ShellThemeContext = createContext<ShellThemeContextValue>(defaultValue);

type ProviderProps = {
  mode: ShellMode;
  onToggleTheme: () => void;
  onSetMode: (next: ShellMode) => void;
  children: React.ReactNode;
};

export function ShellThemeProvider({ mode, onToggleTheme, onSetMode, children }: ProviderProps) {
  const value = useMemo<ShellThemeContextValue>(
    () => ({
      mode,
      theme: getShellTheme(mode),
      toggleTheme: onToggleTheme,
      setMode: onSetMode,
    }),
    [mode, onToggleTheme, onSetMode]
  );
  return <ShellThemeContext.Provider value={value}>{children}</ShellThemeContext.Provider>;
}

export function useShellTheme(): ShellThemeContextValue {
  return useContext(ShellThemeContext);
}
