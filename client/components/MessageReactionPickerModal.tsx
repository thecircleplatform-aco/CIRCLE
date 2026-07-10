import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { AnimatedReactionEmoji } from './chat/AnimatedReactionEmoji';
import { CHAT_REACTION_PACK } from '../lib/chatReactionPack';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
  darkMode?: boolean;
};

const COLS = 5;
const CELL = 56;

export function MessageReactionPickerModal({ visible, onClose, onPick, darkMode = true }: Props) {
  const { width: winW } = useWindowDimensions();
  const cardW = Math.min(320, winW - 32);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View
          style={[
            styles.card,
            darkMode ? styles.cardDark : styles.cardLight,
            { width: cardW },
          ]}
          pointerEvents="auto"
        >
          <Text style={[styles.title, darkMode && styles.titleDark]}>React</Text>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
          >
            {CHAT_REACTION_PACK.map((reaction) => (
              <Pressable
                key={reaction.id}
                onPress={() => {
                  onPick(reaction.emoji);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.cell,
                  { width: (cardW - 24) / COLS, height: CELL },
                  pressed && styles.cellPressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`React with ${reaction.label}`}
              >
                <AnimatedReactionEmoji reaction={reaction} size={40} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  card: {
    borderRadius: 16,
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    maxHeight: '62%',
  },
  cardDark: {
    backgroundColor: 'rgba(22, 27, 34, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  cardLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(248,250,252,0.65)',
    marginBottom: 8,
    textAlign: 'center',
  },
  titleDark: {
    color: 'rgba(248,250,252,0.65)',
  },
  scroll: {
    flexGrow: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  cellPressed: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
});
