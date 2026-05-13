import React, { useEffect, useMemo } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Moon, Settings, StickyNote, Sun } from 'lucide-react-native';

export type ProfileToolboxAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type SlotKey = 'note' | 'settings' | 'theme';

type Props = {
  visible: boolean;
  anchorRect: ProfileToolboxAnchorRect | null;
  isDark: boolean;
  onClose: () => void;
  onNote: () => void;
  onSettings: () => void;
  onToggleTheme: () => void;
  labels: { note: string; settings: string; theme: string };
};

/** One compact toolbar: left → right, theme sits closest to the avatar. */
const SLOT_ORDER: SlotKey[] = ['note', 'settings', 'theme'];
const PAD = 12;
const ITEM = 34;
const ICON = 18;
const ORBIT_GAP = 16;
const BUTTON_CLEARANCE = 26;
const ARC_STEP_DEG = 52;

const ICON_ON_WHITE = 'rgba(15, 23, 42, 0.78)';
function radialMetrics(anchor: ProfileToolboxAnchorRect, winW: number, winH: number) {
  const centerX = anchor.x + anchor.width / 2;
  const centerY = anchor.y + anchor.height / 2;
  const minCenterDistance = (ITEM + BUTTON_CLEARANCE) / 2;
  const baseOrbit = Math.max(anchor.width, anchor.height) / 2 + ORBIT_GAP + ITEM / 2;
  const orbit = Math.max(baseOrbit, minCenterDistance + 1);
  // Aim the arc toward viewport center so top-right anchors open down-left around the PFP.
  const toCenterX = winW / 2 - centerX;
  const toCenterY = winH / 2 - centerY;
  const towardCenterAngle = (Math.atan2(toCenterY, toCenterX) * 180) / Math.PI;
  const topRightBias = centerX > winW * 0.62 && centerY < winH * 0.38;
  // Stabilize the corner case (profile avatar in top-right header).
  const baseAngle = topRightBias ? 154 : towardCenterAngle;
  const arcAngles = [baseAngle - ARC_STEP_DEG, baseAngle, baseAngle + ARC_STEP_DEG];
  const rawSlots = arcAngles.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const left = centerX + Math.cos(rad) * orbit - ITEM / 2;
    const top = centerY + Math.sin(rad) * orbit - ITEM / 2;
    return {
      left,
      right: left + ITEM,
      top,
      bottom: top + ITEM,
    };
  });

  const minLeft = Math.min(...rawSlots.map((s) => s.left));
  const maxRight = Math.max(...rawSlots.map((s) => s.right));
  const minTop = Math.min(...rawSlots.map((s) => s.top));
  const maxBottom = Math.max(...rawSlots.map((s) => s.bottom));

  let shiftX = 0;
  let shiftY = 0;
  if (minLeft < PAD) shiftX = PAD - minLeft;
  else if (maxRight > winW - PAD) shiftX = winW - PAD - maxRight;
  if (minTop < PAD) shiftY = PAD - minTop;
  else if (maxBottom > winH - PAD) shiftY = winH - PAD - maxBottom;

  const slots = rawSlots.map((s) => ({
    left: s.left + shiftX,
    top: s.top + shiftY,
  }));

  return { slots };
}

export default function ProfileHeaderRadialToolbox({
  visible,
  anchorRect,
  isDark,
  onClose,
  onNote,
  onSettings,
  onToggleTheme,
  labels,
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const progress = useSharedValue(0);

  const layout = useMemo(() => {
    if (!anchorRect) return null;
    return radialMetrics(anchorRect, winW, winH);
  }, [anchorRect, winW, winH]);

  useEffect(() => {
    if (!visible || !anchorRect || !layout) {
      progress.value = 0;
      return;
    }
    progress.value = 0;
    progress.value = withSpring(1, {
      damping: 20,
      stiffness: 260,
      mass: 0.82,
      overshootClamping: false,
    });
  }, [visible, anchorRect, progress]);

  const handlers = useMemo(
    () => ({
      note: onNote,
      settings: onSettings,
      theme: onToggleTheme,
    }),
    [onNote, onSettings, onToggleTheme]
  );

  const orbitAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 0.2 + progress.value * 0.8,
    transform: [{ translateY: (1 - progress.value) * 4 }, { scale: 0.9 + progress.value * 0.1 }],
  }));

  const open = visible && anchorRect != null && layout != null;

  if (!open || !layout) {
    return null;
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <Animated.View style={orbitAnimatedStyle}>
          {SLOT_ORDER.map((key, idx) => {
            const icon =
              key === 'note' ? (
                <StickyNote size={ICON} color={ICON_ON_WHITE} strokeWidth={2.1} />
              ) : key === 'settings' ? (
                <Settings size={ICON} color={ICON_ON_WHITE} strokeWidth={2.1} />
              ) : isDark ? (
                <Sun size={ICON} color={ICON_ON_WHITE} strokeWidth={2.1} />
              ) : (
                <Moon size={ICON} color={ICON_ON_WHITE} strokeWidth={2.1} />
              );

            const target = layout.slots[idx] ?? layout.slots[1];
            return (
              <Pressable
                key={key}
                onPress={() => {
                  handlers[key]();
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.radialItem,
                  { left: target.left, top: target.top },
                  pressed && styles.itemPressed,
                ]}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={labels[key]}
              >
                {icon}
              </Pressable>
            );
          })}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.36)',
  },
  radialItem: {
    position: 'absolute',
    width: ITEM,
    height: ITEM,
    borderRadius: ITEM / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.16)',
    shadowColor: '#020617',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  itemPressed: {
    backgroundColor: 'rgba(15, 23, 42, 0.06)',
  },
});
