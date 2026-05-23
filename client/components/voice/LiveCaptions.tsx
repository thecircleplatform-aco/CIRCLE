import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  enabled?: boolean;
};

/**
 * Live captions overlay (future-ready). On web, listens for RTK caption events when available.
 */
export default function LiveCaptions({ enabled = true }: Props) {
  const { theme } = useShellTheme();
  const [line, setLine] = useState('');

  useEffect(() => {
    if (!enabled || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onCaption = (e: Event) => {
      const detail = (e as CustomEvent<{ text?: string }>).detail;
      if (detail?.text) setLine(detail.text);
    };
    window.addEventListener('circle-caption-line', onCaption as EventListener);
    return () => window.removeEventListener('circle-caption-line', onCaption as EventListener);
  }, [enabled]);

  if (!enabled || !line.trim()) return null;

  return (
    <View style={[styles.wrap, { backgroundColor: theme.surface2 }]} pointerEvents="none">
      <Text style={[styles.text, { color: theme.text }]} numberOfLines={3}>
        {line}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 88,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    opacity: 0.92,
    zIndex: 20,
  },
  text: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
