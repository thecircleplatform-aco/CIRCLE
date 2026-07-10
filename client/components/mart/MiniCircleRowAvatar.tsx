import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { CircleCatalogKind } from '../../lib/circleCatalogApi';
import { officialAgentAvatarVariantFromKind } from '../../lib/aiAssistantAvatars';
import { BRAND_MASCOT } from '../../lib/brandAssets';
import { miniCircleAvatarEmoji, usesRivennMascotAvatar } from '../../lib/miniCircleAvatars';
import { miniCircleVisual } from '../../lib/martMiniCircleCatalog';
import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import { CircleOfficialAgentAvatar } from '../CircleOfficialAgentAvatar';
import { MiniCircleKindIcon } from './MiniCircleKindIcon';
import { CircleStudioAvatarDisk } from './CircleStudioAvatarDisk';
import { CircleOfficialAvatarDisk } from './CircleOfficialAvatarDisk';

type Props = {
  kind: CircleCatalogKind;
  size?: number;
  borderColor?: string;
};

/** Chat/list avatar: Noto emoji, Rivenn mascot, or official agent logo — not Mart cover photos. */
export function MiniCircleRowAvatar({ kind, size = 48, borderColor }: Props) {
  const visual = miniCircleVisual(kind);
  const radius = size / 2;
  const shellStyle = [
    styles.shell,
    {
      width: size,
      height: size,
      borderRadius: radius,
      backgroundColor: visual.accentSoft,
      borderColor: borderColor ?? 'transparent',
    },
  ];

  const officialVariant = officialAgentAvatarVariantFromKind(kind);
  if (officialVariant) {
    return (
      <CircleOfficialAgentAvatar variant={officialVariant} size={size} borderColor={borderColor} />
    );
  }

  if (usesRivennMascotAvatar(kind)) {
    return (
      <View style={shellStyle}>
        <Image
          source={BRAND_MASCOT}
          style={{ width: size * 0.78, height: size * 0.78 }}
          contentFit="contain"
        />
      </View>
    );
  }

  // Telegram-style: solid accent circle + white bookmark / pin / studio emoji.
  if (kind === 'save_messages' || kind === 'pinned_messages') {
    return (
      <View style={[shellStyle, { backgroundColor: visual.accent }]}>
        <MiniCircleKindIcon kind={kind} color="#ffffff" size={Math.round(size * 0.44)} />
      </View>
    );
  }

  if (kind === 'circle_studio') {
    return <CircleStudioAvatarDisk size={size} borderColor={borderColor} darkMode={false} />;
  }

  if (kind === 'circle_broadcast') {
    return <CircleOfficialAvatarDisk size={size} borderColor={borderColor} />;
  }

  const emoji = miniCircleAvatarEmoji(kind);
  if (emoji) {
    return (
      <View style={shellStyle}>
        <AnimatedNotoEmoji emoji={emoji} size={Math.round(size * 0.52)} compact animated={false} />
      </View>
    );
  }

  return (
    <View style={shellStyle}>
      <MiniCircleKindIcon kind={kind} color={visual.accent} size={Math.round(size * 0.46)} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
