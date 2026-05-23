import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, ArchiveRestore, Ban, Bell, BellOff, Info, LogOut, Pin, PinOff, Shield } from 'lucide-react-native';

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
  /** Open Secure Chat setup for this row. */
  onSecureChat?: () => void;
  isSecureProtected?: boolean;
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
  onSecureChat,
  isSecureProtected = false,
}: Props) {
  const { theme } = useShellTheme();
  const showLeave =
    (kind === 'circle' && Boolean(onCircleLeave)) ||
    (kind === 'private' && Boolean(onPrivateRemove)) ||
    (kind === 'group' && Boolean(onGroupLeave));
  const leaveLabel =
    kind === 'circle' ? 'Leave circle' : kind === 'group' ? 'Leave group' : 'Remove from list';
  const sheetBg = theme.mode === 'dark' ? theme.elevated : theme.surface;
  const hasDestructive = (kind === 'private' && Boolean(onBlockUser)) || showLeave;
  const rowSurface = { backgroundColor: theme.inputBg, borderColor: theme.inputBorder };
  const sheetShadow = Platform.select({
    web: {
      boxShadow:
        theme.mode === 'dark'
          ? '0 24px 56px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(148, 163, 184, 0.14)'
          : '0 20px 44px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(148, 163, 184, 0.22)',
    },
    ios: {
      shadowColor: '#000000',
      shadowOpacity: theme.mode === 'dark' ? 0.55 : 0.2,
      shadowRadius: 28,
      shadowOffset: { width: 0, height: 18 },
    },
    android: { elevation: 18 },
    default: {},
  });

  const rowStyle = (state: { pressed?: boolean }, destructive?: boolean) => {
    const hovered =
      Platform.OS === 'web' && 'hovered' in state && Boolean((state as { hovered?: boolean }).hovered);
    const active = Boolean(state.pressed || hovered);
    return [
      styles.rowBtn,
      rowSurface,
      destructive && { backgroundColor: theme.errorBg, borderColor: theme.errorBorder },
      active &&
        (destructive ? { backgroundColor: theme.errorBg } : { backgroundColor: theme.listRowPressed }),
    ];
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          sheetShadow,
          { backgroundColor: sheetBg, borderColor: theme.borderSubtle },
        ]}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
            {title}
          </Text>
          {Platform.OS === 'web' ? (
            <Text style={[styles.hint, { color: theme.textMuted }]}>Right-click a chat for this menu</Text>
          ) : null}
        </View>

        {kind === 'circle' && onCircleInfo ? (
          <Pressable
            style={(s) => rowStyle(s)}
            onPress={() => {
              onCircleInfo();
              onClose();
            }}
          >
            <Info size={20} color={theme.icon} strokeWidth={2} />
            <Text style={[styles.rowLabel, { color: theme.text }]}>Circle info</Text>
          </Pressable>
        ) : null}

        {onSecureChat ? (
          <Pressable
            style={(s) => rowStyle(s)}
            onPress={() => {
              onSecureChat();
              onClose();
            }}
          >
            <Shield size={20} color={theme.securityPositive} strokeWidth={2} />
            <Text style={[styles.rowLabel, { color: theme.text }]}>
              {isSecureProtected ? 'Secure Chat settings' : 'Secure Chat'}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          style={(s) => rowStyle(s)}
          onPress={() => {
            onTogglePin();
            onClose();
          }}
        >
          {isPinned ? (
            <PinOff size={20} color={theme.icon} strokeWidth={2} />
          ) : (
            <Pin size={20} color={theme.icon} strokeWidth={2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>{isPinned ? 'Unpin' : 'Pin'}</Text>
        </Pressable>

        <Pressable
          style={(s) => rowStyle(s)}
          onPress={() => {
            onToggleMute();
            onClose();
          }}
        >
          {isMuted ? (
            <Bell size={20} color={theme.icon} strokeWidth={2} />
          ) : (
            <BellOff size={20} color={theme.icon} strokeWidth={2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {isMuted ? 'Unmute notifications' : 'Mute notifications'}
          </Text>
        </Pressable>

        <Pressable
          style={(s) => rowStyle(s)}
          onPress={() => {
            onToggleArchive();
            onClose();
          }}
        >
          {isArchived ? (
            <ArchiveRestore size={20} color={theme.icon} strokeWidth={2} />
          ) : (
            <Archive size={20} color={theme.icon} strokeWidth={2} />
          )}
          <Text style={[styles.rowLabel, { color: theme.text }]}>
            {isArchived ? 'Unarchive chat' : 'Archive chat'}
          </Text>
        </Pressable>

        {hasDestructive ? (
          <View style={[styles.sectionRule, { backgroundColor: theme.borderSubtle }]} />
        ) : null}

        {kind === 'private' && onBlockUser ? (
          <Pressable
            style={(s) => rowStyle(s, true)}
            onPress={() => {
              onBlockUser();
            }}
          >
            <Ban size={20} color={theme.errorText} strokeWidth={2} />
            <Text style={[styles.rowLabel, { color: theme.errorText }]}>Block user</Text>
          </Pressable>
        ) : null}

        {showLeave ? (
          <Pressable
            style={(s) => rowStyle(s, true)}
            onPress={() => {
              if (kind === 'circle') onCircleLeave?.();
              else if (kind === 'group') onGroupLeave?.();
              else onPrivateRemove?.();
            }}
          >
            <LogOut size={20} color={theme.errorText} strokeWidth={2} />
            <Text style={[styles.rowLabel, { color: theme.errorText }]}>{leaveLabel}</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={(state) => {
            const hovered =
              Platform.OS === 'web' &&
              'hovered' in state &&
              Boolean((state as { hovered?: boolean }).hovered);
            const active = Boolean(state.pressed || hovered);
            return [
              styles.cancel,
              {
                backgroundColor: theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : theme.surface2,
                borderColor: theme.inputBorder,
              },
              active && { backgroundColor: theme.listRowPressed },
            ];
          }}
          onPress={onClose}
        >
          <Text style={[styles.cancelText, { color: theme.textSecondary }]}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.52)',
  },
  sheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    gap: 8,
  },
  header: {
    marginBottom: 4,
    gap: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.25,
    lineHeight: 22,
  },
  hint: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 16,
  },
  sectionRule: {
    height: StyleSheet.hairlineWidth,
    marginTop: 4,
    marginBottom: 2,
    alignSelf: 'stretch',
    opacity: 0.9,
  },
  rowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: {
        outlineStyle: 'none',
        transitionProperty: 'background-color, border-color',
        transitionDuration: '100ms',
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  rowLabel: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  cancel: {
    marginTop: 6,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: {
        outlineStyle: 'none',
        transitionProperty: 'background-color',
        transitionDuration: '100ms',
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  cancelText: { fontSize: 15, fontWeight: '600' },
});
