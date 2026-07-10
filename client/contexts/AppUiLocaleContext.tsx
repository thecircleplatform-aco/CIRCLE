import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { appUiLangLabel, type AppUiLang } from '../lib/appUiLang';
import { applyAutoAppUiLangIfNeeded } from '../lib/appUiLocaleAuto';
import { inferAppUiLangFromDevice, loadStoredAppUiLang, saveStoredAppUiLang } from '../lib/appUiLocaleStorage';
import { uiString } from '../lib/appUiStrings';

export type AppUiLocaleContextValue = {
  lang: AppUiLang;
  setLang: (next: AppUiLang) => Promise<void>;
  t: (key: string) => string;
  /** Native language name for the current `lang` */
  label: string;
};

const AppUiLocaleContext = createContext<AppUiLocaleContextValue | null>(null);

export function AppUiLocaleProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppUiLang>(() => inferAppUiLangFromDevice());

  useEffect(() => {
    void (async () => {
      const stored = await loadStoredAppUiLang();
      if (stored) {
        setLangState(stored);
        return;
      }
      await applyAutoAppUiLangIfNeeded(async (next) => {
        setLangState(next);
        await saveStoredAppUiLang(next);
      });
    })();
  }, []);

  const setLang = useCallback(async (next: AppUiLang) => {
    setLangState(next);
    await saveStoredAppUiLang(next);
  }, []);

  const t = useCallback((key: string) => uiString(lang, key), [lang]);
  const label = useMemo(() => appUiLangLabel(lang), [lang]);
  const value = useMemo(() => ({ lang, setLang, t, label }), [lang, setLang, t, label]);

  return <AppUiLocaleContext.Provider value={value}>{children}</AppUiLocaleContext.Provider>;
}

/** Safe outside provider (e.g. tests): falls back to English. */
export function useAppUiLocale(): AppUiLocaleContextValue {
  const v = useContext(AppUiLocaleContext);
  if (!v) {
    return {
      lang: 'en',
      setLang: async () => {},
      t: (key: string) => uiString('en', key),
      label: 'English',
    };
  }
  return v;
}
