import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BUBBLE_TAIL_RADIUS, chatBubbleFlatExtras } from '../../lib/chatBubbleChrome';
import { CHAT_BUBBLE, chatBubbleFromTheme, type ChatBubbleTokens } from '../../lib/chatBubbleTheme';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  outgoing: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
  flush?: boolean;
  tokens?: ChatBubbleTokens;
  style?: StyleProp<ViewStyle>;
};

export function ChatBubbleShell({ outgoing, children, footer, flush, tokens, style }: Props) {
  const { theme } = useShellTheme();
  const bubble = tokens ?? chatBubbleFromTheme(theme);
  const bg = outgoing ? bubble.outgoingBg : bubble.incomingBg;
  const border = outgoing ? bubble.outgoingBorder : bubble.incomingBorder;

  return (
    <View
      style={[
        styles.shell,
        chatBubbleFlatExtras,
        flush && styles.flush,
        {
          backgroundColor: bg,
          borderColor: border,
          borderTopLeftRadius: outgoing ? bubble.radius : BUBBLE_TAIL_RADIUS,
          borderTopRightRadius: bubble.radius,
          borderBottomLeftRadius: bubble.radius,
          borderBottomRightRadius: outgoing ? BUBBLE_TAIL_RADIUS : bubble.radius,
        },
        style,
      ]}
    >
      <View style={[flush ? styles.contentFlush : styles.content, { paddingHorizontal: bubble.padH, paddingVertical: bubble.padV }]}>
        {children}
      </View>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderWidth: 0,
    maxWidth: '100%',
    position: 'relative',
    elevation: 0,
  },
  flush: { paddingHorizontal: 0, paddingVertical: 0 },
  content: {},
  contentFlush: {},
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    paddingHorizontal: CHAT_BUBBLE.padH,
    paddingBottom: 6,
    paddingTop: 2,
  },
});
