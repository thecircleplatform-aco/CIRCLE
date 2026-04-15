import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  count: number;
};

export function UnreadBadge({ count }: Props) {
  const { theme } = useShellTheme();
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.timing(pop, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.timing(pop, { toValue: 0, duration: 160, useNativeDriver: true }),
    ]).start();
  }, [count, pop]);

  if (count <= 0) return null;
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const opacity = pop.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] });
  return (
    <Animated.View
      style={[styles.badge, { backgroundColor: theme.unreadBadge, transform: [{ scale }], opacity }]}
    >
      <Text style={styles.text}>{count > 99 ? '99+' : String(count)}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
});
