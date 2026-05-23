import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

export default function YouHomeSectionTitle({ title, first }: { title: string; first?: boolean }) {
  const { theme } = useShellTheme();
  return (
    <Text style={[styles.title, first && styles.titleFirst, { color: theme.text }]}>{title}</Text>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.35,
    marginTop: 20,
    marginBottom: 12,
    marginLeft: 2,
  },
  titleFirst: {
    marginTop: 8,
  },
});
