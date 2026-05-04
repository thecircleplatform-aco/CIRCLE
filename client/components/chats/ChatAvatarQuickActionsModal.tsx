import React, { useEffect, useMemo, useState } from 'react';
import { Dimensions, Image, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ban, CircleAlert, CircleUserRound, MessageCircle } from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { avatarStyleForGender } from '../../lib/userGender';

export type ChatAvatarQuickActionsAnchorRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type Props = {
  visible: boolean;
  title: string;
  avatarUrl?: string | null;
  avatarGender?: string;
  /** When set, the card is placed beside this on-screen rect (from `measureInWindow`). */
  anchorRect: ChatAvatarQuickActionsAnchorRect | null;
  onClose: () => void;
  onMessage: () => void;
  onReport: () => void;
  onInfo: () => void;
  /** Optional: block DM peer (server). */
  onBlock?: () => void;
};

const PAD = 10;
const GAP = 8;

function computePopoverPosition(
  anchor: ChatAvatarQuickActionsAnchorRect,
  cardW: number,
  cardH: number,
  winW: number,
  winH: number,
  safeTop: number,
  safeBottom: number
): { left: number; top: number } {
  let left = anchor.x + anchor.width + GAP;
  if (left + cardW > winW - PAD) {
    left = anchor.x - cardW - GAP;
  }
  left = Math.max(PAD, Math.min(left, winW - cardW - PAD));

  const bottomLimit = winH - Math.max(safeBottom, 0) - PAD;
  let top = anchor.y + anchor.height / 2 - cardH / 2;
  top = Math.max(safeTop + PAD * 0.5, Math.min(top, bottomLimit - cardH));
  return { left, top };
}

export default function ChatAvatarQuickActionsModal({
  visible,
  title,
  avatarUrl,
  avatarGender,
  anchorRect,
  onClose,
  onMessage,
  onReport,
  onInfo,
  onBlock,
}: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const fallback = avatarStyleForGender(avatarGender);
  const [cardHeight, setCardHeight] = useState(0);

  const { width: winW, height: winH } = Dimensions.get('window');

  const cardWidth = useMemo(() => Math.min(244, winW - PAD * 2), [winW]);

  useEffect(() => {
    if (!visible) setCardHeight(0);
  }, [visible]);

  const position = useMemo(() => {
    if (!visible) return { left: PAD, top: 84 };
    if (!anchorRect) {
      return {
        left: Math.max(PAD, (winW - cardWidth) / 2),
        top: Math.max(insets.top + 56, 96),
      };
    }
    const h = cardHeight > 0 ? cardHeight : 188;
    return computePopoverPosition(anchorRect, cardWidth, h, winW, winH, insets.top, insets.bottom);
  }, [visible, anchorRect, cardWidth, cardHeight, winW, winH, insets.top, insets.bottom]);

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
          backgroundColor: danger ? 'rgba(254, 226, 226, 0.55)' : 'rgba(255, 255, 255, 0.76)',
          borderColor: danger ? 'rgba(220, 38, 38, 0.26)' : 'rgba(148, 163, 184, 0.28)',
          opacity: pressed ? 0.88 : 1,
        },
      ]}
    >
      {icon}
      <Text
        style={[styles.actionLabel, { color: danger ? theme.errorText : theme.text }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          if (h > 0 && Math.abs(h - cardHeight) > 0.5) setCardHeight(h);
        }}
        style={[
          styles.card,
          {
            left: position.left,
            top: position.top,
            width: cardWidth,
            backgroundColor: 'rgba(248, 250, 252, 0.96)',
            borderColor: 'rgba(148, 163, 184, 0.22)',
          },
        ]}
      >
        <View style={styles.headerRow}>
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={[styles.headerAvatar, { borderColor: theme.inputBorder }]} />
          ) : (
            <View
              style={[
                styles.headerAvatar,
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
        </View>
        <View style={styles.actionsRow}>
          {action(<MessageCircle size={18} color={theme.icon} strokeWidth={2.2} />, 'Message', onMessage)}
          {action(<CircleAlert size={18} color={theme.errorText} strokeWidth={2.2} />, 'Report', onReport, true)}
          {action(<CircleUserRound size={18} color={theme.icon} strokeWidth={2.2} />, 'Info', onInfo)}
        </View>
        {onBlock ? (
          <Pressable
            onPress={() => {
              onBlock();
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
            <Ban size={17} color={theme.errorText} strokeWidth={2.2} />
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
    backgroundColor: 'rgba(2, 6, 23, 0.38)',
  },
  card: {
    position: 'absolute',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    ...(Platform.OS === 'web'
      ? {
          boxShadow: '0 14px 32px rgba(2, 6, 23, 0.18)',
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        }
      : {
          shadowColor: '#020617',
          shadowOpacity: 0.2,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 7 },
          elevation: 10,
        }),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    minHeight: 40,
  },
  headerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarGlyph: {
    fontSize: 18,
    fontWeight: '800',
  },
  title: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    minWidth: 0,
    letterSpacing: -0.2,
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
    gap: 3,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 48,
    paddingVertical: 6,
    paddingHorizontal: 2,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  blockBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 40,
  },
});
