import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

type Props = {
  placeholder: string;
  value?: string;
  darkMode?: boolean;
  active?: boolean;
};

export function CircleStudioWizardTypingSlot({
  placeholder,
  value = '',
  darkMode = false,
  active = true,
}: Props) {
  const cursor = useRef(new Animated.Value(1)).current;
  const surface = darkMode ? '#1c1c1e' : '#f1f5f9';
  const border = darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)';
  const placeholderColor = darkMode ? '#64748b' : '#94a3b8';
  const textColor = darkMode ? '#f1f5f9' : '#0f172a';
  const accent = '#2481CC';
  const hasValue = value.trim().length > 0;

  useEffect(() => {
    if (!active) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(cursor, { toValue: 0, duration: 480, useNativeDriver: true }),
        Animated.timing(cursor, { toValue: 1, duration: 480, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, cursor]);

  return (
    <View style={[styles.shell, { backgroundColor: surface, borderColor: border }]}>
      <Text
        style={[styles.text, { color: hasValue ? textColor : placeholderColor }]}
        numberOfLines={2}
      >
        {hasValue ? value : placeholder}
      </Text>
      {active ? (
        <Animated.View style={[styles.cursor, { backgroundColor: accent, opacity: cursor }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginTop: 10,
    marginBottom: 2,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    alignSelf: 'stretch',
  },
  text: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  cursor: {
    width: 2,
    height: 18,
    borderRadius: 1,
  },
});
