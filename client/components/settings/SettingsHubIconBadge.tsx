import React from 'react';
import { StyleSheet, View } from 'react-native';

const SIZE = 40;

type Props = {
  backgroundColor: string;
  children: React.ReactNode;
};

export function SettingsHubIconBadge({ backgroundColor, children }: Props) {
  return <View style={[styles.badge, { backgroundColor }]}>{children}</View>;
}

const styles = StyleSheet.create({
  badge: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
