import React from 'react';
import { Ghost, LifeBuoy } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import type { CircleOfficialAgentAvatarVariant } from '../lib/aiAssistantAvatars';
import { miniCircleVisual } from '../lib/martMiniCircleCatalog';
import CircleLogo from './CircleLogo';

type Props = {
  variant: CircleOfficialAgentAvatarVariant;
  size?: number;
  borderColor?: string;
};

/** Circle ring logo with a centered mini-circle icon (AI Support, Ghost Security). */
export function CircleOfficialAgentAvatar({ variant, size = 40, borderColor }: Props) {
  const visual = miniCircleVisual(variant);
  const logoSize = Math.round(size * 0.78);
  const iconSize = Math.max(12, Math.round(size * 0.34));
  const Icon = variant === 'ghost_security' ? Ghost : LifeBuoy;

  return (
    <View
      style={[
        styles.root,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: visual.accentSoft,
        },
        borderColor ? { borderWidth: 1, borderColor } : null,
      ]}
    >
      <CircleLogo size={logoSize} stroke={visual.accent} />
      <View pointerEvents="none" style={styles.iconOverlay}>
        <Icon color={visual.accent} size={iconSize} strokeWidth={2.4} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
