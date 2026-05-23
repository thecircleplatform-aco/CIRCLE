import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import type { DropPost } from '../../lib/dropsApi';
import ProfileDropsGridTile from './ProfileDropsGridTile';

const GRID_COLUMNS = 2;

function chunkInRows<T>(items: T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += columns) {
    rows.push(items.slice(i, i + columns));
  }
  return rows;
}

type Props = {
  items: DropPost[];
  onItemPress: (item: DropPost) => void;
  onItemLongPress?: (item: DropPost) => void;
};

function ProfileDropsLibraryGrid({ items, onItemPress, onItemLongPress }: Props) {
  const rows = chunkInRows(items, GRID_COLUMNS);
  return (
    <>
      {rows.map((row, rowIndex) => (
        <View key={`row-${rowIndex}`} style={styles.gridRow}>
          {row.map((item) => (
            <View key={item.id} style={styles.gridCell}>
              <ProfileDropsGridTile
                item={item}
                onPress={() => onItemPress(item)}
                onLongPress={onItemLongPress ? () => onItemLongPress(item) : undefined}
              />
            </View>
          ))}
          {row.length < GRID_COLUMNS
            ? Array.from({ length: GRID_COLUMNS - row.length }).map((_, padIndex) => (
                <View key={`pad-${rowIndex}-${padIndex}`} style={styles.gridCell} />
              ))
            : null}
        </View>
      ))}
    </>
  );
}

export default memo(ProfileDropsLibraryGrid);

const styles = StyleSheet.create({
  gridRow: { flexDirection: 'row' },
  gridCell: { flex: 1, maxWidth: '50%' },
});
