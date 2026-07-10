import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  showingOriginal: boolean;
  languageLabel?: string;
  isOutgoing: boolean;
  metaColor: string;
  dividerColor: string;
  onToggle: () => void;
};

/** In-bubble translation divider + tap-to-swap toggle. */
export function ChatTranslationFooter({
  showingOriginal,
  languageLabel,
  isOutgoing,
  metaColor,
  dividerColor,
  onToggle,
}: Props) {
  const label = showingOriginal
    ? languageLabel
      ? `View translation · ${languageLabel}`
      : 'View translation'
    : 'Show original';

  return (
    <View style={styles.block}>
      <View style={[styles.divider, { backgroundColor: dividerColor }]} />
      <Pressable
        onPress={onToggle}
        hitSlop={6}
        style={[styles.toggle, isOutgoing ? styles.toggleOutgoing : styles.toggleIncoming]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Text style={[styles.label, { color: metaColor }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    alignSelf: 'stretch',
    width: '100%',
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    opacity: 0.35,
    marginBottom: 6,
  },
  toggle: {
    alignSelf: 'flex-start',
  },
  toggleIncoming: {
    alignSelf: 'flex-start',
  },
  toggleOutgoing: {
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    opacity: 0.88,
    letterSpacing: 0.02,
  },
});
