import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { CHAT_QUICK_REACTION_EMOJIS } from '../lib/chatQuickReactionEmojis';

type Props = {
  visible: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
};

export function MessageReactionPickerModal({ visible, onClose, onPick }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View style={styles.card} pointerEvents="auto">
          <Text style={styles.title}>React</Text>
          <View style={styles.row}>
            {CHAT_QUICK_REACTION_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => {
                  onPick(e);
                  onClose();
                }}
                style={({ pressed }) => [styles.hit, pressed && styles.hitPressed]}
                accessibilityRole="button"
                accessibilityLabel={`React with ${e}`}
              >
                <Text style={styles.emoji}>{e}</Text>
              </Pressable>
            ))}
          </View>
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
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    minWidth: 280,
    maxWidth: 320,
  },
  title: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(248,250,252,0.65)',
    marginBottom: 10,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  hit: {
    padding: 6,
    borderRadius: 8,
  },
  hitPressed: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  emoji: {
    fontSize: 26,
  },
});
