import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type BusyProps = {
  kind: 'busy';
  caption?: string;
  /** Default matches large list placeholders */
  spinnerSize?: 'small' | 'large';
};

type EmptyStackedProps = {
  kind: 'empty';
  title: string;
  subtitle?: string;
  /** Wider horizontal padding for full-width feeds */
  layout?: 'feed' | 'compact';
};

type EmptyParagraphProps = {
  kind: 'paragraph';
  text: string;
  layout?: 'feed' | 'compact' | 'centered';
  /** Less vertical padding when nested inside a bordered card (e.g. Chats). */
  dense?: boolean;
};

export type AppListStateBlockProps = BusyProps | EmptyStackedProps | EmptyParagraphProps;

/**
 * Consistent loading / empty states for FlatLists and tab canvases.
 */
export function AppListStateBlock(props: AppListStateBlockProps) {
  const { theme } = useShellTheme();

  if (props.kind === 'busy') {
    const pad = props.spinnerSize === 'small' ? styles.busyPadSm : styles.busyPadLg;
    return (
      <View style={[styles.busyRoot, pad]}>
        <ActivityIndicator size={props.spinnerSize === 'small' ? 'small' : 'large'} color={theme.accent} />
        {props.caption ? (
          <Text style={[styles.busyCaption, { color: theme.textMuted }]}>{props.caption}</Text>
        ) : null}
      </View>
    );
  }

  if (props.kind === 'paragraph') {
    const horizontal = props.layout === 'feed' ? 12 : props.layout === 'centered' ? 20 : 16;
    const vertical = props.dense ? 4 : 32;
    return (
      <View style={[styles.emptyRoot, { paddingHorizontal: horizontal, paddingVertical: vertical }]}>
        <Text style={[styles.paragraph, { color: theme.textSecondary }]}>{props.text}</Text>
      </View>
    );
  }

  const horizontal = props.layout === 'feed' ? 12 : 16;
  return (
    <View style={[styles.emptyRoot, { paddingHorizontal: horizontal }]} accessibilityRole="text">
      <Text style={[styles.title, { color: theme.text }]}>{props.title}</Text>
      {props.subtitle ? (
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>{props.subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  busyRoot: {
    alignItems: 'center',
    gap: 12,
  },
  busyPadLg: {
    paddingVertical: 48,
  },
  busyPadSm: {
    paddingVertical: 28,
  },
  busyCaption: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyRoot: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 21,
    maxWidth: 420,
  },
  paragraph: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    maxWidth: 440,
  },
});
