import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import type { CustomKeyboardCommand } from '@/src/chat-kit/keyboard/customKeyboardConfig';
import { StudioActionGrid, type StudioActionItem } from '../mart/StudioActionGrid';

type Props = {
  darkMode?: boolean;
  bodyHeight: number;
  commands: readonly CustomKeyboardCommand[];
  onPickCommand: (command: string) => void;
};

function toActionItems(commands: readonly CustomKeyboardCommand[]): StudioActionItem[] {
  return commands.map((item) => ({
    id: item.id ?? item.command,
    label: item.label,
    command: item.command,
    emoji: item.emoji ?? '▪️',
    description: item.description,
  }));
}

export function CustomKeyboardCommandsPanel({
  darkMode = false,
  bodyHeight,
  commands,
  onPickCommand,
}: Props) {
  return (
    <ScrollView
      style={{ height: bodyHeight, maxHeight: bodyHeight }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="always"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.listWrap}>
        <StudioActionGrid
          actions={toActionItems(commands)}
          darkMode={darkMode}
          layout="list"
          onAction={onPickCommand}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  listWrap: {
    paddingHorizontal: 10,
  },
});
