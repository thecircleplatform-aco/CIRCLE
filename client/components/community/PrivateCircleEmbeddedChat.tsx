import React from 'react';
import { StyleSheet, View } from 'react-native';

import ChatScreen from '../../screens/ChatScreen';

type Props = {
  chatId: string | null;
  darkMode?: boolean;
  onToggleTheme?: () => void;
  onOpenUserProfile?: (userId: string) => void;
};

/**
 * In-hub channel chat — reuses ChatScreen (virtualized FlatList, reactions, voice notes, etc.).
 */
export default function PrivateCircleEmbeddedChat({
  chatId,
  darkMode = false,
  onToggleTheme,
  onOpenUserProfile,
}: Props) {
  if (!chatId) return null;
  return (
    <View style={styles.wrap}>
      <ChatScreen
        mode="group"
        targetId={chatId}
        darkMode={darkMode}
        onToggleTheme={onToggleTheme}
        onOpenUserProfile={onOpenUserProfile}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, minHeight: 320 },
});
