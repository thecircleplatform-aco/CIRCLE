import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';

export type SegmentTabOption<T extends string> = {
  key: T;
  label: string;
};

type Props<T extends string> = {
  value: T;
  options: SegmentTabOption<T>[];
  onChange: (next: T) => void;
  /** Circle accent track + thumb (e.g. Chats); default uses theme segment tokens. */
  variant?: 'default' | 'brand';
  /** Tighter pill for headers (e.g. Chats next to title). */
  compact?: boolean;
};

export function SegmentTabs<T extends string>({
  value,
  options,
  onChange,
  variant = 'default',
  compact = false,
}: Props<T>) {
  const { theme } = useShellTheme();
  const isDark = theme.mode === 'dark';
  const brandTrack = isDark ? 'rgba(34, 158, 217, 0.14)' : 'rgba(34, 158, 217, 0.09)';
  const brandThumbBorder = isDark ? 'rgba(34, 158, 217, 0.42)' : 'rgba(34, 158, 217, 0.28)';
  const anim = useRef(new Animated.Value(options.findIndex((o) => o.key === value))).current;
  const [trackWidth, setTrackWidth] = useState(0);

  useEffect(() => {
    const idx = Math.max(0, options.findIndex((o) => o.key === value));
    Animated.spring(anim, {
      toValue: idx,
      speed: 20,
      bounciness: 6,
      useNativeDriver: true,
    }).start();
  }, [anim, options, value]);

  const tabWidth = trackWidth > 0 ? trackWidth / Math.max(1, options.length) : 0;
  const translateX = Animated.multiply(anim, tabWidth);

  const trackBg = variant === 'brand' ? brandTrack : theme.segmentTrack;
  const thumbBg = variant === 'brand' ? theme.accent : theme.segmentThumb;
  const thumbBorder = variant === 'brand' ? brandThumbBorder : theme.segmentThumbBorder;
  const labelActive = variant === 'brand' ? theme.accentFg : theme.segmentLabelActive;
  const labelIdle = variant === 'brand' ? theme.textSecondary : theme.segmentLabel;

  const rootStyle = compact ? styles.rootCompact : styles.root;
  const tabStyle = compact ? styles.tabCompact : styles.tab;
  const labelStyle = compact ? styles.labelCompact : styles.label;
  /** Horizontal inset for thumb width (root horizontal padding + thumb `left`). */
  const thumbPad = 4;

  /** Light “pill” elevation so the active segment reads like a pressed sheet (iOS settings–style). */
  const thumbLift =
    !isDark && variant === 'default'
      ? Platform.select({
          ios: {
            shadowColor: '#0f172a',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.1,
            shadowRadius: 3,
          },
          android: { elevation: 2 },
          default: { boxShadow: '0 1px 3px rgba(15, 23, 42, 0.12)' },
        })
      : undefined;

  return (
    <View
      style={[rootStyle, { backgroundColor: trackBg }]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width - thumbPad)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          compact ? styles.thumbCompact : styles.thumb,
          {
            width: tabWidth || undefined,
            transform: [{ translateX }],
            backgroundColor: thumbBg,
            borderColor: thumbBorder,
            borderWidth: variant === 'brand' ? 0 : StyleSheet.hairlineWidth,
          },
          thumbLift,
        ]}
      />
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <Pressable key={opt.key} style={tabStyle} onPress={() => onChange(opt.key)}>
            <Text
              style={[labelStyle, { color: active ? labelActive : labelIdle }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 6,
    padding: 2,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    left: 2,
    top: 2,
    bottom: 2,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  rootCompact: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
    borderRadius: 10,
    padding: 2,
    overflow: 'hidden',
  },
  thumbCompact: {
    position: 'absolute',
    left: 2,
    top: 2,
    bottom: 2,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabCompact: {
    flex: 1,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    minWidth: 0,
  },
  labelCompact: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
});
