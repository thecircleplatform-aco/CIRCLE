import { X } from 'lucide-react-native';
import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UserProfileBody } from './UserProfileBody';
import { UserProfileScreenCaptureGuard } from './UserProfileScreenCaptureGuard';

type Props = {
  visible: boolean;
  sessionUserId: string | null;
  targetUserId: string | null;
  darkMode?: boolean;
  onClose: () => void;
  onOpenDirectMessage?: (peerUserId: string) => void;
  onOpenAccountShare?: (userId: string) => void;
  onOpenReportUser?: (targetUserId: string) => void;
  onOpenEditContact?: (targetUserId: string) => void;
};

export function UserProfileModal({
  visible,
  sessionUserId,
  targetUserId,
  darkMode = false,
  onClose,
  onOpenDirectMessage,
  onOpenAccountShare,
  onOpenReportUser,
  onOpenEditContact,
}: Props) {
  const insets = useSafeAreaInsets();
  const card = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';
  const border = darkMode ? 'rgba(148, 163, 184, 0.25)' : 'rgba(148, 163, 184, 0.45)';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {visible ? <UserProfileScreenCaptureGuard variant="modal" /> : null}
      <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close profile" />
        <View
          style={[
            styles.card,
            {
              backgroundColor: card,
              borderColor: border,
              maxHeight: '88%',
            },
          ]}
        >
          <View style={[styles.cardHeader, { borderBottomColor: border }]}>
            <Text style={[styles.headerTitle, { color: text }]}>Profile</Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
            >
              <X color={muted} size={22} strokeWidth={2.4} />
            </Pressable>
          </View>
          <UserProfileBody
            sessionUserId={sessionUserId}
            targetUserId={visible ? targetUserId : null}
            darkMode={darkMode}
            onOpenDirectMessage={onOpenDirectMessage}
            onAfterOpenDm={onClose}
            onOpenAccountShare={onOpenAccountShare}
            onOpenReportUser={onOpenReportUser}
            onOpenEditContact={onOpenEditContact}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  card: {
    zIndex: 1,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    ...Platform.select({
      web: { boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.2,
        shadowRadius: 24,
        elevation: 16,
      },
    }),
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  closeBtn: {
    padding: 4,
  },
});
