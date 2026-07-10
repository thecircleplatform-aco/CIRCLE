import React, { memo } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';

import type { ChatMode } from '@/lib/chatRoute';
import { DeleteForMembersPanel } from './DeleteForMembersPanel';

export type { DeleteMemberRow } from './DeleteForMembersPanel';

type Props = {
  visible: boolean;
  userId: string | null;
  chatId: string | null;
  chatMode: ChatMode | string;
  excludeUserId?: string | null;
  onClose: () => void;
  onConfirm: (userIds: string[]) => void;
};

export const DeleteForMembersModal = memo(function DeleteForMembersModal({
  visible,
  userId,
  chatId,
  chatMode,
  excludeUserId,
  onClose,
  onConfirm,
}: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Delete for specific members</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={20} color="#64748b" />
            </Pressable>
          </View>
          <DeleteForMembersPanel
            active={visible}
            userId={userId}
            chatId={chatId}
            chatMode={chatMode}
            excludeUserId={excludeUserId}
            onConfirm={onConfirm}
          />
          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    maxHeight: '78%',
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
    ...Platform.select({
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.2,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 8 },
        elevation: 12,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
    paddingRight: 8,
  },
  cancelBtn: {
    marginHorizontal: 16,
    marginBottom: 16,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: '#475569' },
});
