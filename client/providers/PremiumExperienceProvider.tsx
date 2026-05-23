import React, { useEffect } from 'react';
import { Platform } from 'react-native';

import { configurePremiumNativeApp } from '../lib/premium/configureNativeApp';

type Props = {
  children: React.ReactNode;
};

/**
 * Mount once at app root: native screen stack tuning + future premium globals.
 */
export function PremiumExperienceProvider({ children }: Props) {
  useEffect(() => {
    if (Platform.OS !== 'web') configurePremiumNativeApp();
  }, []);

  return <>{children}</>;
}
