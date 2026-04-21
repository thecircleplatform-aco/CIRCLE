import {
  Ban,
  ChevronRight,
  Flag,
  Gift,
  HousePlus,
  Lock,
  Pencil,
  Timer,
  Trash2,
  UserX,
} from 'lucide-react-native';
import React from 'react';
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type UserProfileOverflowMenuProps = {
  visible: boolean;
  darkMode: boolean;
  onClose: () => void;
  onAutoDelete: () => void;
  onBlockUser: () => void;
  onEditContact: () => void;
  onDeleteContact: () => void;
  onSendGift: () => void;
  onStartSecretChat: () => void;
  onDisableSharing: () => void;
  onAddToHomeScreen: () => void;
  /** Optional moderation action (not in classic Telegram list, kept for Circle). */
  onReportUser?: () => void;
};

const MENU_MAX_W = 320;

function MenuRow({
  icon: Icon,
  label,
  onPress,
  showChevron,
  iconColor,
  textColor,
}: {
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  label: string;
  onPress: () => void;
  showChevron?: boolean;
  iconColor: string;
  textColor: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Icon size={22} color={iconColor} strokeWidth={2} />
      <Text style={[styles.rowLabel, { color: textColor }]} numberOfLines={1}>
        {label}
      </Text>
      {showChevron ? (
        <ChevronRight size={20} color={iconColor} strokeWidth={2.2} style={styles.rowChevron} />
      ) : (
        <View style={styles.rowChevronSpacer} />
      )}
    </Pressable>
  );
}

/**
 * Telegram-style profile overflow: white card, icon + bold label rows, top “Auto-Delete” with chevron.
 */
export function UserProfileOverflowMenu({
  visible,
  darkMode,
  onClose,
  onAutoDelete,
  onBlockUser,
  onEditContact,
  onDeleteContact,
  onSendGift,
  onStartSecretChat,
  onDisableSharing,
  onAddToHomeScreen,
  onReportUser,
}: UserProfileOverflowMenuProps) {
  const insets = useSafeAreaInsets();
  const { width: winW } = Dimensions.get('window');
  const cardW = Math.min(winW * 0.72, MENU_MAX_W);

  const surface = darkMode ? '#1e293b' : '#ffffff';
  const text = darkMode ? '#f8fafc' : '#0f172a';
  const iconColor = darkMode ? '#e2e8f0' : '#0f172a';
  const divider = darkMode ? 'rgba(148, 163, 184, 0.35)' : 'rgba(0, 0, 0, 0.08)';

  const fire = (fn: () => void) => {
    onClose();
    requestAnimationFrame(() => fn());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.root} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss menu" />
        <View
          style={[
            styles.menuCard,
            {
              top: insets.top + 6,
              right: Math.max(10, insets.right + 4),
              width: cardW,
              backgroundColor: surface,
              borderColor: divider,
            },
          ]}
          pointerEvents="auto"
        >
          <MenuRow
            icon={Timer}
            label="Auto-Delete"
            showChevron
            onPress={() => fire(onAutoDelete)}
            iconColor={iconColor}
            textColor={text}
          />
          <View style={[styles.separator, { backgroundColor: divider }]} />
          <MenuRow
            icon={Ban}
            label="Block user"
            onPress={() => fire(onBlockUser)}
            iconColor={iconColor}
            textColor={text}
          />
          {onReportUser ? (
            <MenuRow
              icon={Flag}
              label="Report user"
              onPress={() => fire(onReportUser)}
              iconColor={iconColor}
              textColor={text}
            />
          ) : null}
          <MenuRow
            icon={Pencil}
            label="Edit Contact"
            onPress={() => fire(onEditContact)}
            iconColor={iconColor}
            textColor={text}
          />
          <MenuRow
            icon={Trash2}
            label="Delete Contact"
            onPress={() => fire(onDeleteContact)}
            iconColor={iconColor}
            textColor={text}
          />
          <MenuRow
            icon={Gift}
            label="Send a Gift"
            onPress={() => fire(onSendGift)}
            iconColor={iconColor}
            textColor={text}
          />
          <MenuRow
            icon={Lock}
            label="Start Secret Chat"
            onPress={() => fire(onStartSecretChat)}
            iconColor={iconColor}
            textColor={text}
          />
          <MenuRow
            icon={UserX}
            label="Disable Sharing"
            onPress={() => fire(onDisableSharing)}
            iconColor={iconColor}
            textColor={text}
          />
          <MenuRow
            icon={HousePlus}
            label="Add to Home Screen"
            onPress={() => fire(onAddToHomeScreen)}
            iconColor={iconColor}
            textColor={text}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  menuCard: {
    position: 'absolute',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    ...Platform.select({
      web: { boxShadow: '0 12px 40px rgba(15, 23, 42, 0.18)' },
      default: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.18,
        shadowRadius: 20,
        elevation: 14,
      },
    }),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 14,
  },
  rowPressed: {
    opacity: 0.72,
  },
  rowLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  rowChevron: {
    marginLeft: 'auto',
  },
  rowChevronSpacer: {
    width: 20,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 4,
    marginHorizontal: 12,
  },
});
