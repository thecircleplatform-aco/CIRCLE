import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RivennCoachPanel, type RivennCoachAsk } from './RivennCoachPanel';

export type RivennCoachExpandedProps = {
  visible: boolean;
  darkMode?: boolean;
  connected?: boolean;
  userId?: string | null;
  chatId?: string | null;
  onAsk?: RivennCoachAsk;
  onInsert?: (text: string) => void;
  onClose: () => void;
};

/**
 * Full Rivenn coach surface.
 *  - Mobile: full-screen modal overlay (back collapses to sub-widget).
 *  - Desktop / wide web: right side-rail; chat stays visible behind, tap the
 *    dimmed backdrop or the X to close.
 */
export function RivennCoachExpanded({
  visible,
  darkMode = false,
  connected = true,
  userId,
  chatId,
  onAsk,
  onInsert,
  onClose,
}: RivennCoachExpandedProps) {
  const { width } = useWindowDimensions();
  const wideRail = Platform.OS === 'web' && width >= 900;

  const panel = (
    <RivennCoachPanel
      variant="expanded"
      darkMode={darkMode}
      connected={connected}
      userId={userId}
      chatId={chatId}
      onAsk={onAsk}
      onInsert={onInsert}
      onClose={onClose}
    />
  );

  if (wideRail) {
    if (!visible) return null;
    return (
      <View style={styles.railRoot} pointerEvents="box-none">
        <Pressable style={styles.railBackdrop} onPress={onClose} accessibilityLabel="Close Rivenn" />
        <View style={[styles.rail, { backgroundColor: darkMode ? '#1c1c1e' : '#ffffff' }]}>{panel}</View>
      </View>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={[styles.modalRoot, { backgroundColor: darkMode ? '#000000' : '#ffffff' }]} edges={['top', 'bottom']}>
        {panel}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: { flex: 1 },
  railRoot: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  railBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.35)' },
  rail: {
    width: 400,
    maxWidth: '92%',
    height: '100%',
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(148,163,184,0.3)',
    ...(Platform.OS === 'web'
      ? { boxShadow: '-8px 0 24px rgba(15,23,42,0.18)' }
      : null),
  },
});
