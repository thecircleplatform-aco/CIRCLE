import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';
import { ReactionAvatarStack } from './ReactionAvatarStack';
import { groupMessageReactions, type ChatReactionEntry } from '../../lib/chatReactions';

type Props = {
  visible: boolean;
  darkMode?: boolean;
  entries: ChatReactionEntry[] | undefined;
  onClose: () => void;
};

export function MessageReactionsDetailModal({
  visible,
  darkMode = true,
  entries,
  onClose,
}: Props) {
  const groups = groupMessageReactions(entries);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
        <View
          style={[styles.card, darkMode ? styles.cardDark : styles.cardLight]}
          pointerEvents="auto"
        >
          <Text style={[styles.title, darkMode && styles.titleDark]}>Reactions</Text>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {groups.map((g) => (
              <View key={g.emoji} style={styles.group}>
                <View style={styles.groupHead}>
                  <AnimatedNotoEmoji emoji={g.emoji} size={28} inline animated />
                  <Text style={[styles.groupCount, darkMode && styles.textDark]}>{g.count}</Text>
                </View>
                {g.users.map((u) => (
                  <View key={`${g.emoji}-${u.userId}`} style={styles.userRow}>
                    <ReactionAvatarStack users={[u]} size={22} max={1} />
                    <Text style={[styles.userLine, darkMode && styles.textDark]}>{u.userName}</Text>
                  </View>
                ))}
              </View>
            ))}
            {!groups.length ? (
              <Text style={[styles.empty, darkMode && styles.textMuted]}>No reactions yet.</Text>
            ) : null}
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
    paddingHorizontal: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  card: {
    width: '100%',
    maxWidth: 320,
    maxHeight: '56%',
    borderRadius: 14,
    paddingTop: 14,
    paddingBottom: 10,
    paddingHorizontal: 14,
    borderWidth: StyleSheet.hairlineWidth,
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
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 10,
    textAlign: 'center',
  },
  titleDark: {
    color: '#e2e8f0',
  },
  scroll: {
    flexGrow: 0,
  },
  group: {
    marginBottom: 12,
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  groupCount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    paddingLeft: 4,
  },
  userLine: {
    fontSize: 14,
    color: '#334155',
  },
  textDark: {
    color: '#e2e8f0',
  },
  textMuted: {
    color: '#94a3b8',
    textAlign: 'center',
    paddingVertical: 8,
  },
  empty: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
  },
});
