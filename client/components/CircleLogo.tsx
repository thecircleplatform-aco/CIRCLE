import React, { useId } from 'react';
import { SvgXml } from 'react-native-svg';

import { appLogoXml } from '../lib/appLogoSvg';

type Props = {
  size?: number;
  /** Thickness of the ring is part of the asset; kept for call-site compatibility. */
  strokeWidth?: number;
  /** Ring color (replaces the asset’s #229ed9). */
  stroke?: string;
};

/**
 * App logo from `logos and default stickers/logo.svg` (hollow ring, brand blue by default).
 */
export default function CircleLogo({ size = 40, stroke = '#229ED9' }: Props) {
  const uid = useId();
  return (
    <SvgXml xml={appLogoXml(stroke, `c-logo-${uid}`)} width={size} height={size} />
  );
}
