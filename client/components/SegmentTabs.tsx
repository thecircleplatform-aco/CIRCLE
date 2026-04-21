import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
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
};

export function SegmentTabs<T extends string>({ value, options, onChange, variant = 'default' }: Props<T>) {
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

  return (
    <View
      style={[styles.root, { backgroundColor: trackBg }]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width - 4)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            width: tabWidth || undefined,
            transform: [{ translateX }],
            backgroundColor: thumbBg,
            borderColor: thumbBorder,
            borderWidth: variant === 'brand' ? 0 : StyleSheet.hairlineWidth,
          },
        ]}
      />
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <Pressable key={opt.key} style={styles.tab} onPress={() => onChange(opt.key)}>
            <Text style={[styles.label, { color: active ? labelActive : labelIdle }]}>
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
    borderRadius: 8,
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
});
