import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ban, CircleAlert, CircleUserRound, MessageCircle } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../../lib/userGender';

type Props = {
  visible: boolean;
  title: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  onClose: () => void;
  onMessage: () => void;
  onReport: () => void;
  onInfo: () => void;
  /** Optional: block DM peer (server). */
  onBlock?: () => void;
};

export default function ChatAvatarQuickActionsModal({
  visible,
  title,
  avatarUrl,
  avatarGender,
  onClose,
  onMessage,
  onReport,
  onInfo,
  onBlock,
}: Props) {
  const { theme } = useShellTheme();
  const fallback = avatarStyleForGender(avatarGender);

  const action = (
    icon: React.ReactNode,
    label: string,
    onPress: () => void,
    danger = false
  ) => (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        {
          backgroundColor: danger ? theme.errorBg : theme.inputBg,
          borderColor: danger ? theme.errorBorder : theme.inputBorder,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      {icon}
      <Text style={[styles.actionLabel, { color: danger ? theme.errorText : theme.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.card, { backgroundColor: theme.inputBg, borderColor: 'rgba(148, 163, 184, 0.26)' }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={[styles.avatar, { borderColor: theme.inputBorder }]} />
        ) : (
          <View
            style={[
              styles.avatar,
              styles.avatarFallback,
              { backgroundColor: fallback.bg, borderColor: theme.inputBorder },
            ]}
          >
            <Text style={[styles.avatarGlyph, { color: fallback.fg }]}>{fallback.glyph}</Text>
          </View>
        )}
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.actionsRow}>
          {action(<MessageCircle size={20} color={theme.icon} strokeWidth={2.2} />, 'Message', onMessage)}
          {action(<CircleAlert size={20} color={theme.errorText} strokeWidth={2.2} />, 'Report', onReport, true)}
          {action(<CircleUserRound size={20} color={theme.icon} strokeWidth={2.2} />, 'Info', onInfo)}
        </View>
        {onBlock ? (
          <Pressable
            onPress={() => {
              onBlock();
              onClose();
            }}
            style={({ pressed }) => [
              styles.blockBtn,
              {
                backgroundColor: theme.errorBg,
                borderColor: theme.errorBorder,
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <Ban size={20} color={theme.errorText} strokeWidth={2.2} />
            <Text style={[styles.actionLabel, { color: theme.errorText }]}>Block user</Text>
          </Pressable>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.45)',
  },
  card: {
    position: 'absolute',
    left: 12,
    top: 84,
    width: 288,
    borderRadius: 8,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    gap: 8,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlyph: {
    fontSize: 20,
    fontWeight: '800',
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    maxWidth: '90%',
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 52,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  blockBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 7,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 44,
    marginTop: 2,
  },
});
