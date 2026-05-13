import { LayoutGrid } from 'lucide-react-native';
import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { MartDeptId } from '../../lib/circleMartCatalog';

type ChipDef = { id: MartDeptId; label: string; sub?: string };

type Props = {
  visible: boolean;
  onClose: () => void;
  chips: ChipDef[];
  activeId: MartDeptId;
  onPick: (id: MartDeptId) => void;
  title: string;
  hint: string;
};

export default function CircleMartDepartmentsModal({
  visible,
  onClose,
  chips,
  activeId,
  onPick,
  title,
  hint,
}: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const maxH = Math.min(height * 0.72, 520);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button">
        <Pressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.elevated,
              borderColor: theme.border,
              paddingBottom: 16 + Math.max(insets.bottom, 8),
              maxHeight: maxH,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.handlePill, { backgroundColor: theme.border }]} />
          <View style={styles.sheetHeader}>
            <View style={[styles.headerIcon, { backgroundColor: theme.accentSoft, borderColor: theme.border }]}>
              <LayoutGrid size={22} color={theme.accent} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.sheetTitle, { color: theme.text }]} numberOfLines={2}>
                {title}
              </Text>
              <Text style={[styles.sheetHint, { color: theme.textMuted }]} numberOfLines={3}>
                {hint}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, { borderColor: theme.border }, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel="Close"
            >
              <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15 }}>✕</Text>
            </Pressable>
          </View>
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.chipList}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {chips.map((c) => {
              const active = c.id === activeId;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    onPick(c.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.chipRow,
                    {
                      borderColor: active ? theme.accent : theme.border,
                      backgroundColor: active ? theme.accentSoft : theme.inputBg,
                    },
                    pressed && { opacity: 0.9 },
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipTitle, { color: theme.text }]}>{c.label}</Text>
                  {c.sub ? (
                    <Text style={[styles.chipSub, { color: theme.textMuted }]}>{c.sub}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
    ...(Platform.OS === 'web' ? ({ padding: 12 } as const) : null),
  },
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderWidth: 1,
    paddingTop: 10,
    paddingHorizontal: 16,
  },
  handlePill: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    marginBottom: 12,
    opacity: 0.55,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 14,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetTitle: { fontSize: 18, fontWeight: '900', letterSpacing: -0.35 },
  sheetHint: { marginTop: 4, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipList: { gap: 10, paddingBottom: 6 },
  chipRow: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  chipTitle: { fontSize: 15, fontWeight: '800' },
  chipSub: { marginTop: 3, fontSize: 12, fontWeight: '600' },
});
