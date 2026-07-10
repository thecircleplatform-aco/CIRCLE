import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import ChatsScreen from '../../screens/tabs/ChatsScreen';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { DESKTOP_CHAT_LIST_DEFAULT } from '../../lib/desktopChatsLayout';

type Props = React.ComponentProps<typeof ChatsScreen> & {
  width?: number;
};

/** Fixed middle column — always visible on desktop (Telegram-style). */
export default function DesktopChatListColumn({ width = DESKTOP_CHAT_LIST_DEFAULT, ...props }: Props) {
  const { theme } = useShellTheme();
  return (
    <View
      style={[
        styles.column,
        {
          width,
          backgroundColor: theme.bg,
        },
      ]}
    >
      <ChatsScreen {...props} desktopListPane isTabActive />
    </View>
  );
}

const styles = StyleSheet.create({
  column: {
    flexShrink: 0,
    minHeight: 0,
    height: '100%',
    overflow: 'hidden',
    ...(Platform.OS === 'web' ? { minWidth: 0 } : {}),
  },
});
