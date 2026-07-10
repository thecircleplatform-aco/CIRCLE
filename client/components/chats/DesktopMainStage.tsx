import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import ChatScreen from '../../screens/ChatScreen';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import type { ParsedChatRoute } from '../../lib/chatRoute';
import type { ChatScreenProps } from '../../screens/ChatScreen';

type Props = {
  children: React.ReactNode;
  showChat: boolean;
  selectedRoute: ParsedChatRoute | null;
  onClearChatSelection: () => void;
  chatProps: Omit<ChatScreenProps, 'mode' | 'targetId' | 'embeddedInDesktopSplit' | 'onGoHome'>;
};

function DesktopChatEmptyPane() {
  const { theme } = useShellTheme();
  const { isZh } = useAppUiLocale();
  return (
    <View style={[styles.emptyPane, { backgroundColor: theme.bg }]}>
      <View style={[styles.emptyInner, { borderColor: theme.border }]}>
        <Text style={[styles.emptyTitle, { color: theme.text }]}>{isZh ? '选择对话' : 'Select a chat'}</Text>
        <Text style={[styles.emptyHint, { color: theme.textMuted }]}>
          {isZh ? '从列表打开一个对话，或使用左侧导航' : 'Pick a chat from the list, or use the nav on the left'}
        </Text>
      </View>
    </View>
  );
}

/** Right pane — active chat thread or the current tab screen. */
export default function DesktopMainStage({
  children,
  showChat,
  selectedRoute,
  onClearChatSelection,
  chatProps,
}: Props) {
  const { theme } = useShellTheme();

  return (
    <View style={[styles.stage, { backgroundColor: theme.bg }]}>
      {showChat && selectedRoute ? (
        <ChatScreen
          key={`${selectedRoute.mode}:${selectedRoute.targetId}`}
          mode={selectedRoute.mode}
          targetId={selectedRoute.targetId}
          embeddedInDesktopSplit
          onGoHome={onClearChatSelection}
          {...chatProps}
        />
      ) : showChat && !selectedRoute ? (
        <DesktopChatEmptyPane />
      ) : (
        <View style={styles.tabHost}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
    alignSelf: 'stretch',
    ...(Platform.OS === 'web' ? { isolation: 'isolate' } as object : {}),
  },
  tabHost: {
    flex: 1,
    width: '100%',
    minWidth: 0,
    minHeight: 0,
    position: 'relative',
    alignSelf: 'stretch',
  },
  emptyPane: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyInner: {
    maxWidth: 320,
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 24,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
});
