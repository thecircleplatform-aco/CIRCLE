import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Menu, X } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { fetchMyStudioCircles, type CreatorStudioCircle } from '../../lib/creatorStudioApi';

type Props = {
  visible: boolean;
  userId: string | null;
  onClose: () => void;
  onMenuCommand: (command: string) => void;
};

export function CircleStudioMenuSheet({ visible, userId, onClose, onMenuCommand }: Props) {
  const { theme } = useShellTheme();
  const [loading, setLoading] = useState(false);
  const [circles, setCircles] = useState<CreatorStudioCircle[]>([]);

  const loadCircles = useCallback(async () => {
    if (!userId) {
      setCircles([]);
      return;
    }
    setLoading(true);
    try {
      const rows = await fetchMyStudioCircles(userId);
      setCircles(rows);
    } catch {
      setCircles([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (visible) void loadCircles();
  }, [visible, loadCircles]);

  const run = (command: string) => {
    onClose();
    onMenuCommand(command);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.sheetHeader}>
            <View style={styles.sheetTitleRow}>
              <Menu size={20} color={theme.accent} strokeWidth={2.2} />
              <Text style={[styles.sheetTitle, { color: theme.text }]}>Studio menu</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close menu">
              <X size={22} color={theme.textMuted} strokeWidth={2.2} />
            </Pressable>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>My Circles</Text>
            {loading ? (
              <ActivityIndicator color={theme.accent} style={styles.loader} />
            ) : circles.length === 0 ? (
              <Text style={[styles.empty, { color: theme.textMuted }]}>
                No Circles yet. Create a Public Circle from the menu below.
              </Text>
            ) : (
              circles.map((c) => (
                <Pressable
                  key={c.id}
                  style={({ pressed }) => [
                    styles.circleRow,
                    { borderColor: theme.borderSubtle, backgroundColor: theme.bg },
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={() => run('#mycircles')}
                >
                  <Text style={[styles.circleTitle, { color: theme.text }]} numberOfLines={1}>
                    {c.title}
                  </Text>
                  <Text style={[styles.circleMeta, { color: theme.textMuted }]} numberOfLines={1}>
                    @{c.slug}.circle
                    {c.badge_label ? ` · ${c.badge_label}` : ''}
                    {typeof c.member_count === 'number' ? ` · ${c.member_count} members` : ''}
                  </Text>
                </Pressable>
              ))
            )}

            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 16 }]}>Actions</Text>
            {[
              { label: 'Studio home', command: '#newcircle', emoji: '🏠' },
              { label: 'Create Circle', command: '#studio_new_circle', emoji: '✨' },
              { label: 'My Circles list', command: '#mycircles', emoji: '📋' },
              { label: 'Circle Manager (Mart)', command: '#studio_circle_manager', emoji: '⚙️' },
              { label: 'Studio info', command: '#studio_info', emoji: 'ℹ️' },
            ].map((item) => (
              <Pressable
                key={item.command}
                style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.8 }]}
                onPress={() => run(item.command)}
              >
                <Text style={styles.actionEmoji}>{item.emoji}</Text>
                <Text style={[styles.actionLabel, { color: theme.text }]}>{item.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '78%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
  },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { fontSize: 17, fontWeight: '800' },
  scroll: { maxHeight: 520 },
  scrollContent: { paddingHorizontal: 18, paddingBottom: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
  loader: { marginVertical: 12 },
  empty: { fontSize: 14, lineHeight: 20, marginBottom: 8 },
  circleRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  circleTitle: { fontSize: 15, fontWeight: '700' },
  circleMeta: { fontSize: 12, marginTop: 2, fontWeight: '500' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  actionEmoji: { fontSize: 18, width: 26, textAlign: 'center' },
  actionLabel: { fontSize: 15, fontWeight: '600' },
});
