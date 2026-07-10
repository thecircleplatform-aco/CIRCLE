import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Bookmark } from 'lucide-react-native';

type Props = {
  chatTitle: string;
  senderLabel: string;
  sentAtLabel: string;
  accentColor: string;
  textColor: string;
  mutedColor: string;
  barColor: string;
};

/** Telegram-style forwarded / saved-from header inside a bubble. */
export function SavedMessageSourceHeader({
  chatTitle,
  senderLabel,
  sentAtLabel,
  accentColor,
  textColor,
  mutedColor,
  barColor,
}: Props) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.bar, { backgroundColor: barColor }]} />
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Bookmark color={accentColor} size={13} strokeWidth={2.4} />
          <Text style={[styles.chatTitle, { color: accentColor }]} numberOfLines={1}>
            {chatTitle || 'Chat'}
          </Text>
        </View>
        <Text style={[styles.sender, { color: textColor }]} numberOfLines={1}>
          {senderLabel || 'Unknown'}
        </Text>
        {sentAtLabel ? (
          <Text style={[styles.time, { color: mutedColor }]} numberOfLines={1}>
            {sentAtLabel}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginBottom: 6,
    gap: 8,
  },
  bar: {
    width: 3,
    borderRadius: 2,
    minHeight: 36,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chatTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800',
  },
  sender: {
    fontSize: 13,
    fontWeight: '600',
  },
  time: {
    fontSize: 11,
    fontWeight: '500',
  },
});
