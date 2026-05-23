import React from 'react';
import { Platform, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionSpringSnap } from '../../lib/appMotion';

type Props = {
  onPress: () => void;
  children: React.ReactNode;
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  size?: number;
};

export function FAB({ onPress, children, accessibilityLabel, style, size = 52 }: Props) {
  const { theme } = useShellTheme();
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[styles.wrap, style, anim]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.9, motionSpringSnap);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, motionSpringSnap);
        }}
        style={[
          styles.btn,
          {
            width: size,
            height: size,
            borderRadius: Platform.OS === 'ios' ? size * 0.28 : 14,
            backgroundColor: theme.text,
            borderColor: theme.mode === 'dark' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.55)',
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 70 },
  btn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 4px 14px rgba(2, 6, 23, 0.22)' }
      : {
          shadowColor: '#020617',
          shadowOpacity: 0.22,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 4 },
          elevation: 8,
        }),
  },
});
