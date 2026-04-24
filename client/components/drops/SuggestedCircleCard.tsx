import { Image } from 'expo-image';
import React, { useMemo, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import type { SuggestedCircle } from '../../lib/dropsApi';

type Props = {
  item: SuggestedCircle;
  onJoin: (circleId: string) => void;
};

export default function SuggestedCircleCard({ item, onJoin }: Props) {
  const { theme } = useShellTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const tone = useMemo(() => {
    const palette = [
      { bg: '#eff6ff', border: '#93c5fd', badge: '#dbeafe' },
      { bg: '#f5f3ff', border: '#c4b5fd', badge: '#ede9fe' },
      { bg: '#ecfeff', border: '#67e8f9', badge: '#cffafe' },
      { bg: '#fff7ed', border: '#fdba74', badge: '#ffedd5' },
      { bg: '#f0fdf4', border: '#86efac', badge: '#dcfce7' },
    ];
    const seed = (item.circleId || item.slug || item.title || '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
    return palette[Math.abs(seed) % palette.length];
  }, [item.circleId, item.slug, item.title]);
  const animateTo = (toValue: number) => {
    Animated.spring(scaleAnim, {
      toValue,
      useNativeDriver: true,
      speed: 22,
      bounciness: 4,
    }).start();
  };
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: null,
    bannerUrl: null,
    title: item.title,
    slug: item.slug,
    rulesText: null,
  });
  return (
    <Animated.View
      style={[
        styles.card,
        {
          backgroundColor: theme.mode === 'dark' ? theme.suggestedCardBg : tone.bg,
          borderColor: theme.mode === 'dark' ? theme.suggestedCardBorder : tone.border,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <View style={styles.top}>
        <View
          style={[
            styles.iconWrap,
            {
              backgroundColor: theme.mode === 'dark' ? theme.accentSoft : tone.badge,
              overflow: 'hidden',
            },
          ]}
        >
          <Image
            source={{ uri: avatarUri }}
            style={styles.iconImg}
            contentFit="cover"
            transition={160}
            cachePolicy="memory-disk"
          />
        </View>
        <View style={styles.topText}>
          <Text style={[styles.kicker, { color: theme.suggestedKicker }]}>Suggested for you</Text>
          <Text style={[styles.title, { color: theme.suggestedTitle }]} numberOfLines={2}>
            {item.title}
          </Text>
        </View>
      </View>
      <Text style={[styles.meta, { color: theme.suggestedMeta }]}>{`${item.memberCount.toLocaleString()} members`}</Text>
      {!item.isMember ? (
        <Pressable
          style={({ pressed }) => [
            styles.joinBtn,
            { backgroundColor: theme.accent, opacity: pressed ? 0.88 : 1 },
          ]}
          onPress={() => onJoin(item.circleId)}
          onPressIn={() => animateTo(0.985)}
          onPressOut={() => animateTo(1)}
          accessibilityRole="button"
          accessibilityLabel={`Join ${item.title}`}
        >
          <Text style={[styles.joinText, { color: theme.accentFg }]}>Join Circle</Text>
        </Pressable>
      ) : (
        <Text style={[styles.joined, { color: theme.mode === 'dark' ? '#86efac' : '#15803d' }]}>You are a member</Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconImg: { width: '100%', height: '100%' },
  topText: { flex: 1, minWidth: 0 },
  kicker: { fontWeight: '700', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 },
  title: { marginTop: 4, fontWeight: '800', fontSize: 16, lineHeight: 21 },
  meta: { marginTop: 10, fontSize: 13, fontWeight: '500' },
  joinBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  joinText: { fontWeight: '800', fontSize: 13 },
  joined: { marginTop: 12, fontWeight: '700', fontSize: 13 },
});
