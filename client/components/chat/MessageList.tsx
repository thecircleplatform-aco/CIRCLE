import React from 'react';
import { FlatList, type FlatListProps } from 'react-native';

export function MessageList<T>(props: FlatListProps<T>) {
  return <FlatList {...props} />;
}

