import React, { useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SHEET_BACKDROP } from './cardShadow';

export type AnchoredMenuRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type AnchoredMenuItem = {
  key: string;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  danger?: boolean;
};

type Props = {
  visible: boolean;
  anchorRect: AnchoredMenuRect | null;
  items: AnchoredMenuItem[];
  onClose: () => void;
  menuWidth?: number;
  align?: 'start' | 'end';
};

const PAD = 10;
const GAP = 6;
const ROW_H = 44;

function computePosition(
  anchor: AnchoredMenuRect,
  menuW: number,
  menuH: number,
  winW: number,
  winH: number,
  safeTop: number,
  safeBottom: number,
  align: 'start' | 'end'
) {
  let left =
    align === 'end' ? anchor.x + anchor.width - menuW : anchor.x;
  left = Math.max(PAD, Math.min(left, winW - menuW - PAD));
  const bottomLimit = winH - Math.max(safeBottom, 0) - PAD;
  let top = anchor.y + anchor.height + GAP;
  if (top + menuH > bottomLimit) top = anchor.y - menuH - GAP;
  top = Math.max(safeTop + PAD * 0.5, Math.min(top, bottomLimit - menuH));
  return { left, top };
}

export function AnchoredMenu({
  visible,
  anchorRect,
  items,
  onClose,
  menuWidth = 212,
  align = 'end',
}: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const [menuHeight, setMenuHeight] = useState(0);
  const { width: winW, height: winH } = Dimensions.get('window');
  const w = Math.min(menuWidth, winW - PAD * 2);
  const estimatedH = Math.max(items.length * ROW_H + 8, ROW_H + 8);

  useEffect(() => {
    if (!visible) setMenuHeight(0);
  }, [visible]);

  const position = useMemo(() => {
    if (!visible) return { left: PAD, top: 84 };
    const h = menuHeight > 0 ? menuHeight : estimatedH;
    if (!anchorRect) {
      return {
        left: Math.max(PAD, align === 'end' ? winW - w - PAD : PAD),
        top: Math.max(insets.top + 48, 72),
      };
    }
    return computePosition(anchorRect, w, h, winW, winH, insets.top, insets.bottom, align);
  }, [visible, anchorRect, w, menuHeight, estimatedH, winW, winH, insets.top, insets.bottom, align]);

  const menuStyle: StyleProp<ViewStyle> = [
    styles.menu,
    {
      left: position.left,
      top: position.top,
      width: w,
      backgroundColor: theme.surface,
      borderColor: theme.borderSubtle,
    },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close menu" />
      <View
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0 && Math.abs(h - menuHeight) > 0.5) setMenuHeight(h);
        }}
        style={menuStyle}
      >
        {items.map((item, index) => (
          <Pressable
            key={item.key}
            onPress={() => {
              item.onPress();
              onClose();
            }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.borderSubtle },
              pressed && { backgroundColor: theme.settingsRowPressed },
            ]}
            accessibilityRole="button"
            accessibilityLabel={item.label}
          >
            <View style={styles.rowIcon}>{item.icon}</View>
            <Text
              style={[styles.rowLabel, { color: item.danger ? theme.settingsDestructive : theme.text }]}
              numberOfLines={1}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: SHEET_BACKDROP },
  menu: {
    position: 'absolute',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    overflow: 'hidden',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 12px 28px rgba(2, 6, 23, 0.16)' }
      : {
          shadowColor: '#020617',
          shadowOpacity: 0.18,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: ROW_H,
    paddingHorizontal: 12,
  },
  rowIcon: { width: 22, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
});
