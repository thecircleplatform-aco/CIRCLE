import React from 'react';

import CircleLogo from '../CircleLogo';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BRANDED_HEADER_LOGO_SIZE } from './brandedHeaderTokens';

type Props = {
  /** Defaults to shell accent. */
  stroke?: string;
};

/** App ring logo at the canonical branded header size. */
export function BrandedHeaderMark({ stroke }: Props) {
  const { theme } = useShellTheme();
  return <CircleLogo size={BRANDED_HEADER_LOGO_SIZE} stroke={stroke ?? theme.accent} />;
}
