import { useEffect, useState } from 'react';
import { Appearance, useColorScheme } from 'react-native';

/** Reliable system light/dark — useColorScheme alone can lag or return null on Android. */
export function useSystemColorScheme(): 'light' | 'dark' {
  const rnScheme = useColorScheme();
  const [appearanceScheme, setAppearanceScheme] = useState<'light' | 'dark' | null>(
    () => Appearance.getColorScheme() ?? null
  );

  useEffect(() => {
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setAppearanceScheme(colorScheme ?? null);
    });
    return () => sub.remove();
  }, []);

  const resolved = appearanceScheme ?? rnScheme ?? 'light';
  return resolved === 'dark' ? 'dark' : 'light';
}
