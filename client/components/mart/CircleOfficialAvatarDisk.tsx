import React from 'react';
import { Megaphone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import CircleLogo from '../CircleLogo';
import { miniCircleVisual } from '../../lib/martMiniCircleCatalog';

type Props = {
  size: number;
  borderColor?: string;
  darkMode?: boolean;
};

/** Circle Official mini-circle logo — brand ring + megaphone (announcements). */
export function CircleOfficialAvatarDisk({ size, borderColor, darkMode = false }: Props) {
  const visual = miniCircleVisual('circle_broadcast');
  const logoSize = Math.round(size * 0.72);
  const iconSize = Math.max(11, Math.round(size * 0.3));

  return (
    <View
      style={[
        styles.disk,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: darkMode ? '#0c4a6e' : '#ffffff',
          borderColor: borderColor ?? (darkMode ? 'rgba(125,211,252,0.25)' : 'rgba(34,158,217,0.22)'),
        },
      ]}
    >
      <CircleLogo size={logoSize} stroke={visual.accent} />
      <View pointerEvents="none" style={styles.iconOverlay}>
        <Megaphone color={visual.accent} size={iconSize} strokeWidth={2.5} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  disk: {
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  iconOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: Math.round(4),
  },
});
