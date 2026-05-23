import { Compass } from 'lucide-react-native';
import React, { memo, useMemo } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';

const ROW_HEIGHT = 72;

const WEB_ROW_RESET = Platform.select({
  web: {
    margin: 0,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    outlineStyle: 'none',
    outlineWidth: 0,
    appearance: 'none',
    WebkitAppearance: 'none',
    textAlign: 'left',
    cursor: 'pointer',
    boxSizing: 'border-box',
  } as const,
  default: {},
});

type Props = {
  circles: DiscoverCircle[];
  onPressCircle: (circle: DiscoverCircle) => void;
  bleed?: boolean;
  contentPadH?: number;
};

const CircleBrowseAvatar = memo(function CircleBrowseAvatar({ uri, title }: { uri: string; title: string }) {
  const { theme } = useShellTheme();
  const letter = (title || 'C').trim().slice(0, 1).toUpperCase();
  return (
    <View style={[styles.avatar, { borderColor: theme.listAvatarBorder }]}>
      {uri ? (
        <Image source={{ uri }} style={styles.avatarImg} resizeMode="cover" />
      ) : (
        <View style={[styles.avatarImg, styles.avatarFallback, { backgroundColor: theme.accentSoft }]}>
          <Text style={[styles.avatarLetter, { color: theme.accent }]}>{letter}</Text>
        </View>
      )}
    </View>
  );
});

const ExploreCircleBrowseRow = memo(function ExploreCircleBrowseRow({
  circle,
  isLast,
  onPress,
}: {
  circle: DiscoverCircle;
  isLast: boolean;
  onPress: () => void;
}) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const avatarUri = useMemo(
    () =>
      resolveCircleAvatarUrl({
        iconUrl: circle.iconUrl,
        bannerUrl: circle.bannerUrl,
        title: circle.title,
        slug: circle.slug,
      }),
    [circle.bannerUrl, circle.iconUrl, circle.slug, circle.title]
  );

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        WEB_ROW_RESET,
        {
          backgroundColor: pressed ? theme.listRowPressed : theme.listRowBg,
          borderBottomColor: theme.listRowBorder,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <CircleBrowseAvatar uri={avatarUri} title={circle.title} />
      <View style={styles.textCol}>
        <Text numberOfLines={1} style={[styles.title, { color: theme.text }]}>
          {circle.title}
        </Text>
        <Text style={[styles.meta, { color: theme.textMuted }]}>
          {t('explore.circles.memberCount').replace('{count}', String(circle.memberCount))}
          {circle.isMember ? ` · ${t('explore.circles.joined')}` : ''}
        </Text>
      </View>
      <Compass size={18} color={theme.accent} strokeWidth={2.2} />
    </Pressable>
  );
});

/** Circle directory inside the parent Explore ScrollView (plain rows — no nested FlashList). */
export default function ExploreCircleBrowseList({ circles, onPressCircle, bleed = false, contentPadH = 16 }: Props) {
  const { theme } = useShellTheme();
  const bleedPad = Math.max(0, contentPadH);

  if (circles.length === 0) return null;

  return (
    <View style={styles.block}>
      <View
        collapsable={false}
        style={[
          styles.listShell,
          bleed && [
            styles.listShellBleed,
            {
              marginLeft: -bleedPad,
              marginRight: -bleedPad,
              ...(Platform.OS === 'web'
                ? ({
                    width: `calc(100% + ${bleedPad * 2}px)`,
                    maxWidth: `calc(100% + ${bleedPad * 2}px)`,
                  } as const)
                : { alignSelf: 'stretch' }),
            },
          ],
          {
            backgroundColor: theme.surface,
            borderColor: theme.listRowBorder,
            borderWidth: StyleSheet.hairlineWidth,
          },
        ]}
      >
        {circles.map((circle, index) => (
          <ExploreCircleBrowseRow
            key={circle.circleId}
            circle={circle}
            isLast={index === circles.length - 1}
            onPress={() => onPressCircle(circle)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    marginTop: 4,
    marginBottom: 8,
  },
  listShell: {
    borderRadius: 12,
    overflow: 'hidden',
    minHeight: ROW_HEIGHT,
  },
  listShellBleed: {},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: ROW_HEIGHT,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontSize: 18,
    fontWeight: '800',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  meta: {
    fontSize: 12,
    fontWeight: '500',
  },
});
