import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { DropPost } from '../../lib/dropsApi';

type Props = {
  item: DropPost;
  onPress?: () => void;
  onLongPress?: () => void;
};

export default function ProfileDropsGridTile({ item, onPress, onLongPress }: Props) {
  const uri = item.imageUrl || item.videoUrl;
  const body = uri ? (
    <Image source={{ uri }} style={styles.gridImg} resizeMode="cover" />
  ) : (
    <View style={[styles.gridImg, styles.gridFallback]}>
      <Text style={styles.gridFallbackText} numberOfLines={3}>
        {item.text || 'Drop'}
      </Text>
    </View>
  );

  if (!onPress && !onLongPress) {
    return <View style={styles.gridTile}>{body}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={320}
      accessibilityRole="button"
      style={({ pressed }) => [styles.gridTile, pressed && { opacity: 0.9 }]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gridTile: {
    flex: 1,
    aspectRatio: 1,
    margin: 4,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#1e293b',
  },
  gridImg: {
    width: '100%',
    height: '100%',
  },
  gridFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  gridFallbackText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
});
