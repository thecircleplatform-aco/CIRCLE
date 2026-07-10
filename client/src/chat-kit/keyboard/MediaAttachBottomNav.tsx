import { ClipboardList, FileText, Image as ImageIcon, MapPin } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { keyboardCapsuleSpring } from './keyboardPanelMotion';

export type MediaAttachTab = 'gallery' | 'file' | 'location' | 'checklist';

const TABS: readonly {
  id: MediaAttachTab;
  label: string;
  Icon: typeof ImageIcon;
}[] = [
  { id: 'gallery', label: 'Gallery', Icon: ImageIcon },
  { id: 'file', label: 'File', Icon: FileText },
  { id: 'location', label: 'Location', Icon: MapPin },
  { id: 'checklist', label: 'Checklist', Icon: ClipboardList },
];

type Props = {
  value: MediaAttachTab;
  onChange: (tab: MediaAttachTab) => void;
  darkMode?: boolean;
  bottomInset?: number;
};

export const MEDIA_ATTACH_BOTTOM_NAV_H = 56;

export function MediaAttachBottomNav({
  value,
  onChange,
  darkMode = false,
  bottomInset = 0,
}: Props) {
  const [barWidth, setBarWidth] = useState(0);
  const pillX = useSharedValue(0);
  const activeIndex = Math.max(0, TABS.findIndex((t) => t.id === value));
  const tabWidth = barWidth > 0 ? barWidth / TABS.length : 0;

  useEffect(() => {
    if (tabWidth <= 0) return;
    pillX.value = withSpring(activeIndex * tabWidth, keyboardCapsuleSpring);
  }, [activeIndex, pillX, tabWidth]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: tabWidth,
    opacity: tabWidth > 0 ? 1 : 0,
  }));

  const palette = darkMode
    ? {
        surface: 'transparent',
        border: 'rgba(255,255,255,0.08)',
        muted: '#8696a0',
        accent: '#229ED9',
        accentBg: 'rgba(34, 158, 217, 0.18)',
      }
    : {
        surface: 'transparent',
        border: 'rgba(148, 163, 184, 0.22)',
        muted: '#8696a0',
        accent: '#229ED9',
        accentBg: 'rgba(34, 158, 217, 0.12)',
      };

  const onBarLayout = (e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      style={[
        styles.bar,
        {
          height: MEDIA_ATTACH_BOTTOM_NAV_H + bottomInset,
          paddingBottom: bottomInset,
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
      ]}
      onLayout={onBarLayout}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.pill, { backgroundColor: palette.accentBg }, pillStyle]}
      />
      {TABS.map(({ id, label, Icon }) => {
        const selected = value === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            onPress={() => onChange(id)}
            style={({ pressed }) => [styles.cell, pressed && { opacity: 0.78 }]}
          >
            <View style={styles.iconWrap}>
              <Icon
                size={20}
                color={selected ? palette.accent : palette.muted}
                strokeWidth={2.1}
              />
            </View>
            <Text
              style={[
                styles.label,
                { color: selected ? palette.accent : palette.muted },
                selected && styles.labelActive,
              ]}
              numberOfLines={1}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: 6,
    height: 44,
    borderRadius: 12,
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    paddingBottom: 2,
    gap: 2,
    zIndex: 1,
  },
  iconWrap: {
    width: 34,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
  },
  labelActive: {
    fontWeight: '700',
  },
});
