import React, { useEffect, useMemo } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { AnchoredMenuItem, AnchoredMenuRect } from '../ui/AnchoredMenu';
import { quarterArcRadialSlots } from './quarterArcRadialLayout';

export type HeaderProfileQuickMenuAnchorRect = AnchoredMenuRect;
export type HeaderProfileQuickMenuItem = AnchoredMenuItem;

const ITEM = 44;
const ICON_SLOT = 22;

type Props = {
  visible: boolean;
  anchorRect: HeaderProfileQuickMenuAnchorRect | null;
  items: HeaderProfileQuickMenuItem[];
  onClose: () => void;
};

export default function HeaderProfileQuickMenu({ visible, anchorRect, items, onClose }: Props) {
  const { theme } = useShellTheme();
  const { width: winW, height: winH } = useWindowDimensions();
  const progress = useSharedValue(0);

  const slots = useMemo(() => {
    if (!anchorRect || items.length === 0) return [];
    return quarterArcRadialSlots(anchorRect, items.length, winW, winH, { itemSize: ITEM });
  }, [anchorRect, items.length, winW, winH]);

  useEffect(() => {
    if (!visible || !anchorRect) {
      progress.value = 0;
      return;
    }
    progress.value = 0;
    progress.value = withSpring(1, {
      damping: 18,
      stiffness: 300,
      mass: 0.72,
    });
  }, [visible, anchorRect, progress]);

  const open = visible && anchorRect != null && slots.length === items.length;
  if (!open) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close menu"
      />
      <View style={styles.layer} pointerEvents="box-none">
        {items.map((item, idx) => {
          const pos = slots[idx];
          if (!pos) return null;
          return (
            <RadialIconButton
              key={item.key}
              left={pos.left}
              top={pos.top}
              label={item.label}
              icon={item.icon}
              danger={item.danger}
              theme={theme}
              progress={progress}
              onPress={() => {
                item.onPress();
                onClose();
              }}
            />
          );
        })}
      </View>
    </Modal>
  );
}

function RadialIconButton({
  left,
  top,
  label,
  icon,
  danger,
  theme,
  progress,
  onPress,
}: {
  left: number;
  top: number;
  label: string;
  icon: React.ReactNode;
  danger?: boolean;
  theme: ReturnType<typeof useShellTheme>['theme'];
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const itemStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const scale = 0.75 + p * 0.25;
    return {
      opacity: p,
      transform: [{ scale }],
    };
  });

  return (
    <Animated.View
      style={[styles.itemWrap, { left, top, width: ITEM, height: ITEM }, itemStyle]}
      pointerEvents="box-none"
    >
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [
          styles.item,
          {
            backgroundColor: theme.surface,
            borderColor: danger ? theme.errorBorder : theme.borderSubtle,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View style={styles.iconSlot}>{icon}</View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.4)',
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
  },
  itemWrap: {
    position: 'absolute',
  },
  item: {
    width: ITEM,
    height: ITEM,
    borderRadius: ITEM / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#020617',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  iconSlot: {
    width: ICON_SLOT,
    height: ICON_SLOT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
