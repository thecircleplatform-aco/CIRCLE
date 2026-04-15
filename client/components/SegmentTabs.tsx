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
};

export function SegmentTabs<T extends string>({ value, options, onChange }: Props<T>) {
  const { theme } = useShellTheme();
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

  return (
    <View
      style={[styles.root, { backgroundColor: theme.segmentTrack }]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width - 6)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            width: tabWidth || undefined,
            transform: [{ translateX }],
            backgroundColor: theme.segmentThumb,
            borderColor: theme.segmentThumbBorder,
          },
        ]}
      />
      {options.map((opt) => {
        const active = value === opt.key;
        return (
          <Pressable key={opt.key} style={styles.tab} onPress={() => onChange(opt.key)}>
            <Text style={[styles.label, { color: active ? theme.segmentLabelActive : theme.segmentLabel }]}>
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
    borderRadius: 14,
    padding: 3,
    overflow: 'hidden',
  },
  thumb: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    minHeight: 34,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});
