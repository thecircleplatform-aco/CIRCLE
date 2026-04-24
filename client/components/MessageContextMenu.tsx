import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

export type MessageMenuItem = {
  key: string;
  label: string;
  destructive?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  items: MessageMenuItem[];
  onClose: () => void;
};

const MENU_MIN_WIDTH = 200;
const MENU_MAX_WIDTH = 280;

export function MessageContextMenu({ visible, anchorX, anchorY, items, onClose }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const left = Math.max(8, Math.min(anchorX, winW - MENU_MAX_WIDTH - 8));
  const top = Math.max(8, Math.min(anchorY, winH - items.length * 48 - 24));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalRoot} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss menu" />
        <View
          style={[styles.sheet, { left, top, minWidth: MENU_MIN_WIDTH, maxWidth: MENU_MAX_WIDTH }]}
          pointerEvents="box-none"
        >
          {items.map((it) => (
            <Pressable
              key={it.key}
              onPress={() => {
                // Run the action before closing so web keeps the user gesture (e.g. window.prompt for edit).
                it.onPress();
                onClose();
              }}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              accessibilityRole="button"
              accessibilityLabel={it.label}
            >
              <Text style={[styles.label, it.destructive && styles.destructive]}>{it.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  sheet: {
    position: 'absolute',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    paddingVertical: 6,
    ...Platform.select({
      web: {
        boxShadow: '0 8px 32px rgba(15, 23, 42, 0.18)',
      },
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.15,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
      },
    }),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  row: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  rowPressed: {
    backgroundColor: 'rgba(241, 245, 249, 0.95)',
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  destructive: {
    color: '#b91c1c',
  },
});
