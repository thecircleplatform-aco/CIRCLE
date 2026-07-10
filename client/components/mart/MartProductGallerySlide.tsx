import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { MartGallerySlide } from '../../lib/martMiniCircleGallery';

type Props = {
  slide: MartGallerySlide;
  width: number;
};

export default function MartProductGallerySlide({ slide, width }: Props) {
  const cardW = Math.round(width * 0.42);
  const cardH = Math.round(cardW * (16 / 9));

  return (
    <View style={[styles.card, { width: cardW, height: cardH }]}>
      <Image source={slide.source} style={StyleSheet.absoluteFill} contentFit="cover" />
      <View style={[styles.overlay, { backgroundColor: `${slide.accent}CC` }]} />
      <View style={styles.content}>
        <View style={[styles.accentBar, { backgroundColor: '#fff' }]} />
        <Text style={styles.headline} numberOfLines={2}>
          {slide.headline}
        </Text>
        <Text style={styles.subline} numberOfLines={3}>
          {slide.subline}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.82,
  },
  content: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 14,
    gap: 6,
  },
  accentBar: {
    width: 28,
    height: 3,
    borderRadius: 999,
    marginBottom: 4,
    opacity: 0.9,
  },
  headline: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 20,
  },
  subline: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
  },
});
