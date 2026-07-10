import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getShellTheme, type ShellMode, type ShellTheme } from '../lib/shellTheme';
import { isStudioPreview, resolveShellThemeForPreview, subscribeStudioPreview } from '../lib/studioPreviewRuntime';

export type ThemePreference = 'system' | 'light' | 'dark';

export type ShellThemeContextValue = {
  /** Resolved light/dark used for theming UI. */
  mode: ShellMode;
  /** User preference including system. */
  themePreference: ThemePreference;
  theme: ShellTheme;
  toggleTheme: () => void;
  setThemePreference: (next: ThemePreference) => void;
  /** @deprecated Use setThemePreference */
  setMode: (next: ThemePreference) => void;
};

const defaultValue: ShellThemeContextValue = {
  mode: 'light',
  themePreference: 'system',
  theme: getShellTheme('light'),
  toggleTheme: () => {},
  setThemePreference: () => {},
  setMode: () => {},
};

const ShellThemeContext = createContext<ShellThemeContextValue>(defaultValue);

type ProviderProps = {
  mode: ShellMode;
  preference: ThemePreference;
  onToggleTheme: () => void;
  onSetMode: (next: ThemePreference) => void;
  children: React.ReactNode;
};

export function ShellThemeProvider({ mode, preference, onToggleTheme, onSetMode, children }: ProviderProps) {
  const [previewRev, setPreviewRev] = useState(0);
  useEffect(() => {
    if (!isStudioPreview()) return undefined;
    return subscribeStudioPreview(() => setPreviewRev((n) => n + 1));
  }, []);

  const value = useMemo<ShellThemeContextValue>(
    () => ({
      mode,
      themePreference: preference,
      theme: isStudioPreview() ? resolveShellThemeForPreview(mode) : getShellTheme(mode),
      toggleTheme: onToggleTheme,
      setThemePreference: onSetMode,
      setMode: onSetMode,
    }),
    [mode, preference, onToggleTheme, onSetMode, previewRev]
  );
  return <ShellThemeContext.Provider value={value}>{children}</ShellThemeContext.Provider>;
}

export function useShellTheme(): ShellThemeContextValue {
  return useContext(ShellThemeContext);
}
