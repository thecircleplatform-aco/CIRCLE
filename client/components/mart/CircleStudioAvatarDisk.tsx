import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import { miniCircleAvatarEmoji } from '../../lib/miniCircleAvatars';

type Props = {
  size: number;
  borderColor?: string;
  darkMode?: boolean;
};

/** Chat/list PFP — white disk + static Studio emoji (Saved Messages layout, light surface). */
export function CircleStudioAvatarDisk({ size, borderColor, darkMode = false }: Props) {
  const emoji = miniCircleAvatarEmoji('circle_studio') ?? '🛠️';
  const glyphSize = Math.round(size * 0.52);

  return (
    <View
      style={[
        styles.disk,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: darkMode ? '#f8fafc' : '#ffffff',
          borderColor: borderColor ?? (darkMode ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)'),
        },
      ]}
    >
      <AnimatedNotoEmoji emoji={emoji} size={glyphSize} compact animated={false} />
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
});
