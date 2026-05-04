import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

type Props = {
  left: React.ReactNode;
  right: React.ReactNode;
  searchRow?: React.ReactNode;
  style?: ViewStyle;
};

export function ChatHeader({ left, right, searchRow, style }: Props) {
  return (
    <View style={[styles.header, style]}>
      <View style={styles.row}>
        <View style={styles.left}>{left}</View>
        <View style={styles.right}>{right}</View>
      </View>
      {searchRow}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(15, 23, 42, 0.08)',
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  left: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

