import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, ArchiveRestore, Ban, Bell, BellOff, Info, LogOut, Pin, PinOff } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ChatRowKind } from '../../hooks/useChatListPreferencesStore';

type Props = {
  visible: boolean;
  title: string;
  kind: ChatRowKind;
  isPinned: boolean;
  isMuted: boolean;
  isArchived: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleMute: () => void;
  onToggleArchive: () => void;
  /** Leave circle (server). */
  onCircleLeave?: () => void;
  /** Circle profile, link, QR, storage (community rows only). */
  onCircleInfo?: () => void;
  /** Hide private chat (after server hide when available). */
  onPrivateRemove?: () => void;
  /** Block DM peer (server). Private chats only. */
  onBlockUser?: () => void;
  /** Leave user group (server). */
  onGroupLeave?: () => void;
};

export default function ChatRowActionsSheet({
  visible,
  title,
  kind,
  isPinned,
  isMuted,
  isArchived,
  onClose,
  onTogglePin,
  onToggleMute,
  onToggleArchive,
  onCircleLeave,
  onCircleInfo,
  onPrivateRemove,
  onBlockUser,
  onGroupLeave,
}: Props) {
  const { theme } = useShellTheme();
  const showLeave =
    (kind === 'circle' && Boolean(onCircleLeave)) ||
    (kind === 'private' && Boolean(onPrivateRemove)) ||
    (kind === 'group' && Boolean(onGroupLeave));
  const leaveLabel =
    kind === 'circle' ? 'Leave circle' : kind === 'group' ? 'Leave group' : 'Remove from list';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
          {title}
        </Text>
        {Platform.OS === 'web' ? (
          <Text style={[styles.hint, { color: theme.textMuted }]}>Right-click a chat for this menu</Text>
        ) : null}

        {kind === 'circle' && onCircleInfo ? (
          <Pressable
            style={[styles.rowBtn, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
            onPress={() => {
              onCircleInfo();
              onClose();
            }}
          >
            <Info size={20} color={theme.icon} strokeWidth={2.2} />
            <Text style={[styles.rowLabel, { color: theme.text }]}>Circle info</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={[styles.rowBtn, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
          onPress={() => {
            onTogglePin();
            onClose();
          }}
        >
          {isPinned ? (
            <PinOff size={20} color={theme.icon} strokeWidth={2.2} />
          ) : (
            <Pin size={20} color={theme.icon} strokeWidth={2.2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>{isPinned ? 'Unpin' : 'Pin'}</Text>
        </Pressable>

        <Pressable
          style={[styles.rowBtn, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
          onPress={() => {
            onToggleMute();
            onClose();
          }}
        >
          {isMuted ? (
            <Bell size={20} color={theme.icon} strokeWidth={2.2} />
          ) : (
            <BellOff size={20} color={theme.icon} strokeWidth={2.2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {isMuted ? 'Unmute notifications' : 'Mute notifications'}
          </Text>
        </Pressable>

        <Pressable
          style={[styles.rowBtn, { backgroundColor: theme.inputBg, borderColor: theme.inputBorder }]}
          onPress={() => {
            onToggleArchive();
            onClose();
          }}
        >
          {isArchived ? (
            <ArchiveRestore size={20} color={theme.icon} strokeWidth={2.2} />
          ) : (
            <Archive size={20} color={theme.icon} strokeWidth={2.2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {isArchived ? 'Unarchive chat' : 'Archive chat'}
          </Text>
        </Pressable>

        {kind === 'private' && onBlockUser ? (
          <Pressable
            style={[styles.rowBtn, styles.dangerBtn, { borderColor: theme.errorBorder }]}
            onPress={() => {
              onBlockUser();
            }}
          >
            <Ban size={20} color={theme.errorText} strokeWidth={2.2} />
            <Text style={[styles.rowLabel, { color: theme.errorText }]}>Block user</Text>
          </Pressable>
        ) : null}

        {showLeave ? (
          <Pressable
            style={[styles.rowBtn, styles.dangerBtn, { borderColor: theme.errorBorder }]}
            onPress={() => {
              if (kind === 'circle') onCircleLeave?.();
              else if (kind === 'group') onGroupLeave?.();
              else onPrivateRemove?.();
            }}
          >
            <LogOut size={20} color={theme.errorText} strokeWidth={2.2} />
            <Text style={[styles.rowLabel, { color: theme.errorText }]}>{leaveLabel}</Text>
          </Pressable>
        ) : null}

        <Pressable style={[styles.cancel, { backgroundColor: theme.segmentTrack }]} onPress={onClose}>
          <Text style={[styles.cancelText, { color: theme.textSecondary }]}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
  sheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 10,
  },
  title: { fontSize: 17, fontWeight: '800', marginBottom: 4 },
  hint: { fontSize: 12, fontWeight: '500', marginBottom: 6 },
  rowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dangerBtn: {
    backgroundColor: 'transparent',
  },
  rowLabel: { fontSize: 16, fontWeight: '700' },
  cancel: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '700' },
});
