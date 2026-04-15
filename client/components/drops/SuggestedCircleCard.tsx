import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { SuggestedCircle } from '../../lib/dropsApi';

type Props = {
  item: SuggestedCircle;
  onJoin: (circleId: string) => void;
};

export default function SuggestedCircleCard({ item, onJoin }: Props) {
  const { theme } = useShellTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.suggestedCardBg, borderColor: theme.suggestedCardBorder },
      ]}
    >
      <Text style={[styles.kicker, { color: theme.suggestedKicker }]}>Suggested Circle</Text>
      <Text style={[styles.title, { color: theme.suggestedTitle }]}>{item.title}</Text>
      <Text style={[styles.meta, { color: theme.suggestedMeta }]}>{`${item.memberCount} members`}</Text>
      {!item.isMember ? (
        <Pressable style={[styles.joinBtn, { backgroundColor: theme.accent }]} onPress={() => onJoin(item.circleId)}>
          <Text style={[styles.joinText, { color: theme.accentFg }]}>Join Circle</Text>
        </Pressable>
      ) : (
        <Text style={styles.joined}>Already joined</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
  },
  kicker: { fontWeight: '700', fontSize: 11, textTransform: 'uppercase' },
  title: { marginTop: 6, fontWeight: '800', fontSize: 16 },
  meta: { marginTop: 3, fontSize: 12 },
  joinBtn: {
    marginTop: 10,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  joinText: { fontWeight: '800', fontSize: 12 },
  joined: { marginTop: 10, color: '#86efac', fontWeight: '700', fontSize: 12 },
});
