import React, { useCallback, useMemo } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { PickedVideo } from '../../lib/videoSend';
import { ChatMediaKeyboardView } from '../../src/chat-kit/keyboard/ChatMediaKeyboardView';

type Props = {
  visible: boolean;
  onClose: () => void;
  darkMode?: boolean;
  onPickImage: (uri: string, width: number, height: number) => void;
  onPickVideo: (picked: PickedVideo) => void;
};

export function ChatMediaAttachModal({
  visible,
  onClose,
  darkMode = false,
  onPickImage,
  onPickVideo,
}: Props) {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const { theme } = useShellTheme();

  const palette = useMemo(
    () => ({
      bg: theme.surface2,
      text: theme.text,
      muted: theme.textMuted,
      border: theme.border,
    }),
    [theme]
  );

  const onAfterPick = useCallback(() => {
    onClose();
  }, [onClose]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingTop: insets.top }]}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.bg, borderColor: palette.border, maxWidth: Math.min(winW, 520) },
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: palette.text }]}>Send media</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              hitSlop={12}
              style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.65 : 1 }]}
            >
              <X size={22} color={palette.text} strokeWidth={2.2} />
            </Pressable>
          </View>
          <Text style={[styles.sub, { color: palette.muted }]}>
            Pick from recent items or use the live preview to snap a photo.
          </Text>

          <View style={styles.body}>
            <ChatMediaKeyboardView
              active={visible}
              darkMode={darkMode}
              onPickImage={onPickImage}
              onPickVideo={onPickVideo}
              onAfterPick={onAfterPick}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxHeight: '88%',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  sub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 6,
    marginBottom: 8,
  },
  closeBtn: {
    padding: 6,
  },
  body: {
    flex: 1,
    minHeight: 280,
  },
});
