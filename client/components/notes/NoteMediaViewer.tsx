import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Dimensions, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { NoteMediaItem } from '../../lib/notesApi';

const W = Dimensions.get('window').width;

type Props = {
  visible: boolean;
  media: NoteMediaItem[];
  initialIndex?: number;
  onClose: () => void;
};

export default function NoteMediaViewer({ visible, media, initialIndex = 0, onClose }: Props) {
  const [index, setIndex] = useState(initialIndex);
  const item = media[index];

  if (!visible || !item) return null;

  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(media.length - 1, i + 1));

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.close} onPress={onClose} hitSlop={12}>
          <X size={26} color="#fff" />
        </Pressable>
        {media.length > 1 && (
          <Text style={styles.counter}>
            {index + 1} / {media.length}
          </Text>
        )}
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={styles.stage}>
          <Image source={{ uri: item.url }} style={styles.image} resizeMode="contain" />
        </Animated.View>
        {index > 0 && (
          <Pressable style={[styles.nav, styles.navLeft]} onPress={prev}>
            <ChevronLeft size={28} color="#fff" />
          </Pressable>
        )}
        {index < media.length - 1 && (
          <Pressable style={[styles.nav, styles.navRight]} onPress={next}>
            <ChevronRight size={28} color="#fff" />
          </Pressable>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center' },
  close: { position: 'absolute', top: 48, right: 20, zIndex: 10, padding: 8 },
  counter: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    fontWeight: '600',
  },
  stage: { width: W, height: W * 1.1, alignItems: 'center', justifyContent: 'center' },
  image: { width: W - 24, height: '100%' },
  nav: {
    position: 'absolute',
    top: '45%',
    padding: 12,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 24,
  },
  navLeft: { left: 8 },
  navRight: { right: 8 },
});
