import { X } from 'lucide-react-native';
import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleAccountStatusSection } from '../CircleAccountStatusSection';
import { getShellTheme } from '../../lib/shellTheme';

type Props = {
  visible: boolean;
  darkMode?: boolean;
  trustSessionUserId?: string | null;
  onClose: () => void;
};

/** Circle health / violations — same data as Settings status pie. */
export function GhostCircleStatusSheet({
  visible,
  darkMode = false,
  trustSessionUserId,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const theme = getShellTheme(darkMode ? 'dark' : 'light');

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: theme.surface },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.text }]}>Your Circle status</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} color={theme.textMuted} strokeWidth={2.2} />
            </Pressable>
          </View>
          <Text style={[styles.sub, { color: theme.textMuted }]}>
            Ghost removals and community signals affect your health score below.
          </Text>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <CircleAccountStatusSection
              theme={theme}
              trustSessionUserId={trustSessionUserId}
              accountSeed={trustSessionUserId}
            />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '88%',
    paddingTop: 14,
    paddingHorizontal: 14,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 -8px 32px rgba(15, 23, 42, 0.2)' }
      : {}),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  sub: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  scroll: {
    maxHeight: 520,
  },
  scrollContent: {
    paddingBottom: 12,
  },
});
