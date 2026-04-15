import { Image } from 'expo-image';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DiscoverCircle } from '../lib/circleSpacesApi';
import { allFallbackCircleCovers, pickCircleCoverImage } from '../lib/circleCoverImage';

type Props = {
  item: DiscoverCircle;
  joining: boolean;
  onOpen: () => void;
};

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  return String(Math.round(n));
}

function formatLastActivity(ts: number): string {
  if (!ts) return 'New';
  const d = Date.now() - ts;
  if (d < 60_000) return 'Active now';
  if (d < 3_600_000) return `${Math.max(1, Math.floor(d / 60_000))}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)}d ago`;
  return 'Earlier';
}

export default function CircleCard({ item, joining, onOpen }: Props) {
  const imageCandidates = useMemo(() => {
    const topicCover = pickCircleCoverImage({ title: item.title, slug: item.slug, rulesText: item.rulesText });
    const fallbackCovers = allFallbackCircleCovers();
    const set = new Set<string>();
    if (item.bannerUrl && item.bannerUrl.trim()) set.add(item.bannerUrl.trim());
    set.add(topicCover);
    fallbackCovers.forEach((u) => set.add(u));
    return Array.from(set);
  }, [item.bannerUrl, item.rulesText, item.slug, item.title]);
  const [imgIndex, setImgIndex] = useState(0);
  const activeUri = imageCandidates[imgIndex] || null;
  const showImage = Boolean(activeUri);
  const subtitle = item.rulesText?.trim() || `#${item.slug} · community`;

  React.useEffect(() => {
    setImgIndex(0);
  }, [item.circleId, imageCandidates.length]);

  const onImageError = () => {
    setImgIndex((prev) => {
      const next = prev + 1;
      return next < imageCandidates.length ? next : prev;
    });
  };

  const exhausted = imgIndex >= imageCandidates.length - 1 && !showImage;
  const ctaLabel = joining ? 'Joining…' : item.isMember ? 'Open' : 'Join & open';
  const a11yLabel = `${item.title}. ${formatCount(item.memberCount)} members. ${formatLastActivity(
    item.lastActivityAt ?? 0
  )}. ${item.isMember ? 'Open circle' : 'Join and open'}.`;

  return (
    <View style={styles.card}>
      {showImage ? (
        <Image
          source={{ uri: activeUri! }}
          style={styles.cover}
          contentFit="cover"
          transition={220}
          cachePolicy="memory-disk"
          onError={onImageError}
        />
      ) : (
        <View style={[styles.cover, styles.coverFallback]} />
      )}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: exhausted ? 0.22 : 0.28 }} />
        <View
          style={[
            styles.tonalBottom,
            exhausted && styles.tonalBottomStrong,
          ]}
        />
      </View>

      <View style={styles.content}>
        <View>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.meta} numberOfLines={1}>
            {formatCount(item.memberCount)} members · {formatLastActivity(item.lastActivityAt ?? 0)}
          </Text>
          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed, joining && styles.buttonDisabled]}
            onPress={onOpen}
            disabled={joining}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            accessibilityState={{ disabled: joining }}
          >
            {joining ? (
              <View style={styles.buttonInner}>
                <ActivityIndicator size="small" color="#f8fafc" />
                <Text style={styles.buttonText}>{ctaLabel}</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>{ctaLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 212,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#0b1220',
    marginBottom: 12,
  },
  cover: {
    ...StyleSheet.absoluteFillObject,
  },
  coverFallback: {
    backgroundColor: '#1e293b',
  },
  tonalBottom: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.42)',
  },
  tonalBottomStrong: {
    backgroundColor: 'rgba(2, 6, 23, 0.58)',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.35,
    lineHeight: 24,
  },
  subtitle: {
    color: 'rgba(241, 245, 249, 0.88)',
    fontSize: 13,
    fontWeight: '500',
    marginTop: 5,
    lineHeight: 18,
  },
  bottomRow: { gap: 10 },
  meta: {
    color: 'rgba(203, 213, 225, 0.92)',
    fontWeight: '600',
    fontSize: 12,
    letterSpacing: 0.1,
  },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  buttonPressed: {
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  buttonDisabled: {
    opacity: 0.75,
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
    letterSpacing: 0.2,
  },
});
