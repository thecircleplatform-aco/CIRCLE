import { Image } from 'expo-image';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import type { SuggestedCircle } from '../../lib/dropsApi';

type Props = {
  item: SuggestedCircle;
  onJoin: (circleId: string) => void;
};

export default function SuggestedCircleCard({ item, onJoin }: Props) {
  const { theme } = useShellTheme();
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: null,
    bannerUrl: null,
    title: item.title,
    slug: item.slug,
    rulesText: null,
  });
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.suggestedCardBg, borderColor: theme.suggestedCardBorder },
      ]}
    >
      <View style={styles.top}>
        <View style={[styles.iconWrap, { backgroundColor: theme.accentSoft, overflow: 'hidden' }]}>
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
          style={[styles.joinBtn, { backgroundColor: theme.accent }]}
          onPress={() => onJoin(item.circleId)}
          accessibilityRole="button"
          accessibilityLabel={`Join ${item.title}`}
        >
          <Text style={[styles.joinText, { color: theme.accentFg }]}>Join Circle</Text>
        </Pressable>
      ) : (
        <Text style={[styles.joined, { color: theme.mode === 'dark' ? '#86efac' : '#15803d' }]}>You are a member</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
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
