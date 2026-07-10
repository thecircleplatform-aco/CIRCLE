import React, { useMemo } from 'react';

import {
  layoutActionMenuNearBubble,
  type BubbleAnchorRect,
  type BubbleSide,
} from '../src/chat-kit/popover/messagePopoverLayout';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Copy,
  Download,
  Flag,
  ImageDown,
  Languages,
  Link2,
  Mic,
  Reply,
  Share2,
  SmilePlus,
  Trash2,
  UserRound,
  XCircle,
} from 'lucide-react-native';

export type MessageMenuItem = {
  key: string;
  label: string;
  destructive?: boolean;
  /** When true, tapping runs onPress without dismissing the toolbox (drill-down menus). */
  keepPopoverOpen?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  items: MessageMenuItem[];
  onClose: () => void;
  bubbleRect?: BubbleAnchorRect | null;
  bubbleSide?: BubbleSide;
};

const MENU_MIN_WIDTH = 216;
const MENU_MAX_WIDTH = 300;
const ROW_MIN_H = 46;
const SHEET_PAD_V = 8;
const ICON_W = 36;

const LEAD_IN_KEYS = new Set(['profile', 'transcribe_voice', 'react']);
const CORE_KEYS = new Set(['copy', 'reply', 'translate']);

function menuIconForKey(key: string): React.ComponentType<{ size: number; color: string; strokeWidth?: number }> | null {
  switch (key) {
    case 'profile':
      return UserRound;
    case 'transcribe_voice':
      return Mic;
    case 'react':
      return SmilePlus;
    case 'copy':
      return Copy;
    case 'copy_link':
      return Link2;
    case 'reply':
      return Reply;
    case 'save_to_gallery':
      return ImageDown;
    case 'save_to_downloads':
      return Download;
    case 'share':
      return Share2;
    case 'translate':
    case 'translate_pick_lang':
      return Languages;
    case 'delete':
    case 'delete_for_me':
    case 'delete_for_specific':
    case 'delete_everyone':
      return Trash2;
    case 'report':
      return Flag;
    case 'remove':
      return XCircle;
    default:
      return null;
  }
}

function dividerBeforeItem(items: MessageMenuItem[], index: number): boolean {
  if (index <= 0) return false;
  const it = items[index];
  const prev = items[index - 1];
  if (LEAD_IN_KEYS.has(prev.key) && CORE_KEYS.has(it.key)) return true;
  if (it.destructive && !prev.destructive) return true;
  return false;
}

function estimateMenuHeight(items: MessageMenuItem[]): number {
  let h = SHEET_PAD_V * 2;
  for (let i = 0; i < items.length; i++) {
    if (dividerBeforeItem(items, i)) h += 9;
    h += ROW_MIN_H;
  }
  return h;
}

export function MessageContextMenu({
  visible,
  anchorX,
  anchorY,
  items,
  onClose,
  bubbleRect,
  bubbleSide = 'incoming',
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const estH = useMemo(() => estimateMenuHeight(items), [items]);
  const { left, top } = useMemo(() => {
    if (bubbleRect && bubbleRect.width > 0 && bubbleRect.height > 0) {
      return layoutActionMenuNearBubble(bubbleRect, bubbleSide, winW, winH, estH);
    }
    return {
      left: Math.max(8, Math.min(anchorX, winW - MENU_MAX_WIDTH - 8)),
      top: Math.max(8, Math.min(anchorY, winH - estH - 16)),
    };
  }, [anchorX, anchorY, bubbleRect, bubbleSide, estH, winW, winH]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalRoot} pointerEvents="box-none">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss menu" />
        <View
          style={[styles.sheet, { left, top, minWidth: MENU_MIN_WIDTH, maxWidth: MENU_MAX_WIDTH }]}
          pointerEvents="box-none"
        >
          {items.map((it, index) => (
            <React.Fragment key={it.key}>
              {dividerBeforeItem(items, index) ? <View style={styles.divider} /> : null}
              <Pressable
                onPress={() => {
                  const action = it.onPress;
                  onClose();
                  // Defer so overlay Modal teardown does not eat the next native dialog / Modal open (especially web).
                  setTimeout(action, 0);
                }}
                style={(state) => {
                  const hovered =
                    Platform.OS === 'web' && 'hovered' in state && Boolean((state as { hovered?: boolean }).hovered);
                  const active = state.pressed || hovered;
                  return [
                    styles.row,
                    active && (it.destructive ? styles.rowActiveDestructive : styles.rowActive),
                  ];
                }}
                accessibilityRole="button"
                accessibilityLabel={it.label}
              >
                <MenuLeadingIcon destructive={it.destructive} menuKey={it.key} />
                <Text
                  style={[styles.label, it.destructive && styles.labelDestructive]}
                  numberOfLines={2}
                >
                  {it.label}
                </Text>
              </Pressable>
            </React.Fragment>
          ))}
        </View>
      </View>
    </Modal>
  );
}

function MenuLeadingIcon({
  menuKey,
  destructive,
}: {
  menuKey: string;
  destructive?: boolean;
}) {
  const Icon = menuIconForKey(menuKey);
  if (!Icon) {
    return <View style={styles.iconPad} />;
  }
  const iconColor = destructive
    ? 'rgba(185, 28, 28, 0.92)'
    : menuKey === 'profile'
      ? 'rgba(37, 99, 235, 0.95)'
      : 'rgba(71, 85, 105, 0.92)';
  return (
    <View style={styles.iconPad}>
      <Icon size={19} color={iconColor} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  sheet: {
    position: 'absolute',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingVertical: SHEET_PAD_V,
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '0 12px 48px rgba(15, 23, 42, 0.2), 0 0 0 1px rgba(148, 163, 184, 0.25)',
        // @ts-expect-error RN web accepts cursor on View-style objects
        cursor: 'default',
      },
      default: {
        shadowColor: '#0f172a',
        shadowOpacity: 0.2,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
        elevation: 12,
      },
    }),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148, 163, 184, 0.45)',
    marginVertical: 4,
    marginHorizontal: 12,
  },
  row: {
    minHeight: ROW_MIN_H,
    paddingVertical: 10,
    paddingRight: 16,
    paddingLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
        transitionProperty: 'background-color',
        transitionDuration: '90ms',
        // @ts-expect-error RN web
        cursor: 'pointer',
      },
      default: {},
    }),
  },
  rowActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
  },
  rowActiveDestructive: {
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
  },
  iconPad: {
    width: ICON_W,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.15,
    color: '#1e293b',
  },
  labelDestructive: {
    color: '#b91c1c',
  },
});
