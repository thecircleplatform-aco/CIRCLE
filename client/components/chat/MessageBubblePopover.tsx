import {
  Bookmark,
  Copy,
  Download,
  Eye,
  Flag,
  ImageDown,
  Languages,
  Link2,
  Mic,
  Pin,
  PinOff,
  Reply,
  Share2,
  SmilePlus,
  Trash2,
  UserRound,
  XCircle,
  ChevronLeft,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  animateMessagePopoverClose,
  animateMessagePopoverOpen,
  MESSAGE_POPOVER_MOTION_MS,
} from './messagePopoverMotion';

import { AnimatedReactionEmoji } from './AnimatedReactionEmoji';
import { MessageReactionsRow } from './MessageReactionsRow';
import { CHAT_QUICK_REACTIONS } from '../../lib/chatReactionPack';
import { groupMessageReactions, type ChatReactionEntry } from '../../lib/chatReactions';
import { resolveShadow } from '../../lib/platformShadow';
import { horizontalRailScrollProps } from '../../lib/webVisualSafe';
import {
  layoutMessagePopoverNearBubble,
  POPOVER_REACTION_STRIP_H,
  POPOVER_TAB_H,
  type BubbleAnchorRect,
  type BubbleSide,
} from '../../src/chat-kit/popover/messagePopoverLayout';
import type { MessageMenuItem } from '../MessageContextMenu';

type MessagePopoverTab = 'actions' | 'views' | 'reactions';

export type MessagePopoverActionsPanel = {
  title: string;
  onBack: () => void;
  items?: MessageMenuItem[];
  content?: React.ReactNode;
  bodyHeight?: number;
};

type Props = {
  visible: boolean;
  anchorX: number;
  anchorY: number;
  bubbleRect?: BubbleAnchorRect | null;
  bubbleSide?: BubbleSide;
  layoutWidth?: number;
  layoutHeight?: number;
  /** Reserve space for floating composer/footer so popovers stay above it. */
  bottomInset?: number;
  darkMode?: boolean;
  menuItems: MessageMenuItem[];
  /** Replaces the actions list with a drill-down panel (delete options, member picker, …). */
  actionsPanel?: MessagePopoverActionsPanel | null;
  currentReaction?: string | null;
  messageReactionEntries?: ChatReactionEntry[];
  viewCount?: number | null;
  viewsLabel?: string;
  showViewsTab?: boolean;
  /** Quick reaction rail above toolbox (user can react). */
  reactionsEnabled?: boolean;
  /** Reactions tab — only when someone already reacted. */
  showReactionsTab?: boolean;
  onPickReaction: (emoji: string) => void;
  onMoreReactions: () => void;
  onOpenReactionDetails?: () => void;
  onOpenViews?: () => void;
  onClose: () => void;
  /** Fired after squeeze-out animation completes. */
  onDismissed?: () => void;
};

const POPOVER_SAFE_TOP = 8;
const POPOVER_SAFE_BOTTOM = 16;
const ROW_MIN_H = 44;
const SHEET_PAD_V = 4;
const ICON_W = 32;
const REACTION_HIT = 40;
const QUICK_RAIL_GAP = 6;
const REACTIONS_TAB_PAD = 12;
const REACTION_PILL_ROW_H = 30;
const DESTRUCTIVE_DIVIDER_H = 5;

const cardLayout = LinearTransition.duration(120);

function menuIconForKey(key: string) {
  switch (key) {
    case 'profile':
      return UserRound;
    case 'transcribe_voice':
      return Mic;
    case 'save_to_circle':
      return Bookmark;
    case 'pin_message':
      return Pin;
    case 'unpin_message':
      return PinOff;
    case 'react':
      return SmilePlus;
    case 'seen_by':
      return Eye;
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

/** Quick reactions stacked above tabbed toolbox, beside the message bubble. */
export function MessageBubblePopover({
  visible,
  anchorX,
  anchorY,
  bubbleRect,
  bubbleSide = 'incoming',
  layoutWidth,
  layoutHeight,
  bottomInset = 0,
  darkMode = false,
  menuItems,
  actionsPanel = null,
  currentReaction,
  messageReactionEntries,
  viewCount,
  viewsLabel,
  showViewsTab = false,
  reactionsEnabled = true,
  showReactionsTab = false,
  onPickReaction,
  onMoreReactions,
  onOpenReactionDetails,
  onOpenViews,
  onClose,
  onDismissed,
}: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const areaW = layoutWidth && layoutWidth > 0 ? layoutWidth : winW;
  const areaH = layoutHeight && layoutHeight > 0 ? layoutHeight : winH;
  const [tab, setTab] = useState<MessagePopoverTab>('actions');
  const stackOpacity = useSharedValue(visible ? 1 : 0);
  const stackScale = useSharedValue(visible ? 1 : 0.9);
  const stackScaleY = useSharedValue(visible ? 1 : 0.94);
  const backdropOpacity = useSharedValue(visible ? 1 : 0);
  const onDismissedRef = useRef(onDismissed);
  onDismissedRef.current = onDismissed;

  useEffect(() => {
    if (visible) {
      setTab('actions');
      animateMessagePopoverOpen(stackOpacity, stackScale, stackScaleY);
      backdropOpacity.value = withTiming(1, { duration: 100, easing: Easing.out(Easing.cubic) });
      return;
    }
    backdropOpacity.value = withTiming(0, {
      duration: MESSAGE_POPOVER_MOTION_MS,
      easing: Easing.in(Easing.cubic),
    });
    animateMessagePopoverClose(stackOpacity, stackScale, stackScaleY);
    const dismissTimer = setTimeout(() => {
      onDismissedRef.current?.();
    }, MESSAGE_POPOVER_MOTION_MS);
    return () => clearTimeout(dismissTimer);
  }, [visible, stackOpacity, stackScale, stackScaleY, backdropOpacity]);

  useEffect(() => {
    if (!showReactionsTab && tab === 'reactions') setTab('actions');
  }, [showReactionsTab, tab]);

  const filteredMenuItems = useMemo(
    () => menuItems.filter((it) => it.key !== 'react' && it.key !== 'seen_by'),
    [menuItems]
  );

  const panelMenuItems = useMemo(
    () => (actionsPanel?.items ?? []).filter((it) => it.key !== 'react' && it.key !== 'seen_by'),
    [actionsPanel?.items]
  );

  const renderMenuRows = (items: MessageMenuItem[]) =>
    items.map((it, index) => {
      const Icon = menuIconForKey(it.key);
      const row = (
        <Pressable
          key={it.key}
          onPress={() => {
            const action = it.onPress;
            if (it.keepPopoverOpen) {
              action();
              return;
            }
            onClose();
            setTimeout(action, 0);
          }}
          style={({ pressed }) => [
            styles.menuRow,
            pressed && (it.destructive ? styles.menuRowDestructive : styles.menuRowActive),
          ]}
          accessibilityRole="button"
          accessibilityLabel={it.label}
        >
          <View style={styles.iconPad}>
            {Icon ? (
              <Icon
                size={18}
                color={it.destructive ? '#b91c1c' : darkMode ? '#cbd5e1' : '#475569'}
                strokeWidth={2}
              />
            ) : null}
          </View>
          <Text
            style={[
              styles.menuLabel,
              darkMode && styles.menuLabelDark,
              it.destructive && styles.menuLabelDestructive,
            ]}
            numberOfLines={2}
          >
            {it.label}
          </Text>
        </Pressable>
      );
      const divider =
        index > 0 && it.destructive && !items[index - 1]?.destructive ? (
          <View
            key={`${it.key}-divider`}
            style={[styles.divider, darkMode && styles.dividerDark]}
          />
        ) : null;
      return (
        <React.Fragment key={it.key}>
          {divider}
          {row}
        </React.Fragment>
      );
    });

  const menuListHeight = (items: MessageMenuItem[]) => {
    if (items.length === 0) return 0;
    let h = SHEET_PAD_V * 2;
    items.forEach((it, index) => {
      if (index > 0 && it.destructive && !items[index - 1]?.destructive) {
        h += DESTRUCTIVE_DIVIDER_H;
      }
      h += ROW_MIN_H;
    });
    return h;
  };

  const quickRailH = reactionsEnabled ? POPOVER_REACTION_STRIP_H + QUICK_RAIL_GAP : 0;
  const maxActionsBodyH = Math.max(
    ROW_MIN_H,
    areaH - bottomInset - POPOVER_SAFE_TOP - POPOVER_SAFE_BOTTOM - POPOVER_TAB_H - quickRailH - 8
  );

  const actionsContentH = actionsPanel
    ? actionsPanel.bodyHeight ??
      (actionsPanel.content
        ? maxActionsBodyH
        : 40 + menuListHeight(panelMenuItems) + 44)
    : menuListHeight(filteredMenuItems);
  const actionsBodyH = Math.min(actionsContentH, maxActionsBodyH);

  const reactionGroups = useMemo(
    () => groupMessageReactions(messageReactionEntries),
    [messageReactionEntries]
  );
  const reactionsTabRows = Math.max(1, Math.ceil(reactionGroups.length / 2));
  const reactionsBodyH =
    REACTIONS_TAB_PAD * 2 + reactionsTabRows * (REACTION_PILL_ROW_H + 4);
  const viewsBodyH = 88;
  const bodyHeight =
    tab === 'actions' ? actionsBodyH : tab === 'views' ? viewsBodyH : reactionsBodyH;
  const anchorBodyHeight = Math.max(actionsBodyH, viewsBodyH, reactionsBodyH);

  const popoverLayout = useMemo(() => {
    if (bubbleRect && bubbleRect.width > 0 && bubbleRect.height > 0) {
      return layoutMessagePopoverNearBubble(
        bubbleRect,
        bubbleSide,
        areaW,
        areaH,
        anchorBodyHeight,
        bottomInset,
        quickRailH
      );
    }
    const width = Math.min(220, areaW - 20);
    const left = Math.max(10, Math.min(anchorX - width / 2, areaW - width - 10));
    const top = Math.max(8, Math.min(anchorY, areaH - bottomInset - 120));
    return { left, top, width };
  }, [
    anchorX,
    anchorY,
    bubbleRect,
    bubbleSide,
    areaW,
    areaH,
    bodyHeight,
    anchorBodyHeight,
    bottomInset,
    quickRailH,
  ]);

  const tabs = useMemo(() => {
    const out: { id: MessagePopoverTab; label: string }[] = [{ id: 'actions', label: 'Actions' }];
    if (showViewsTab) out.push({ id: 'views', label: 'Views' });
    if (showReactionsTab) out.push({ id: 'reactions', label: 'Reactions' });
    return out;
  }, [showViewsTab, showReactionsTab]);

  const stackMotion = useAnimatedStyle(() => ({
    opacity: stackOpacity.value,
    transform: [{ scale: stackScale.value }, { scaleY: stackScaleY.value }],
  }));

  const backdropMotion = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const stackOrigin =
    bubbleSide === 'incoming'
      ? Platform.OS === 'web'
        ? ({ transformOrigin: 'left center' } as object)
        : null
      : Platform.OS === 'web'
        ? ({ transformOrigin: 'right center' } as object)
        : null;

  const cardStyle = [
    darkMode ? styles.cardDark : styles.cardLight,
    Platform.OS !== 'web' ? styles.cardShadowNative : styles.cardShadowWeb,
  ];

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[StyleSheet.absoluteFillObject, { bottom: bottomInset }, backdropMotion]}
      >
        <Pressable
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onPress={onClose}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[
          styles.stack,
          stackMotion,
          stackOrigin,
          {
            left: popoverLayout.left,
            top: popoverLayout.top,
            width: popoverLayout.width,
          },
        ]}
      >
        {reactionsEnabled ? (
          <View style={[styles.quickReactionRail, ...cardStyle]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.quickReactionContent}
              {...horizontalRailScrollProps()}
            >
              {CHAT_QUICK_REACTIONS.map((reaction) => {
                const active = currentReaction === reaction.emoji;
                return (
                  <Pressable
                    key={reaction.id}
                    onPress={() => {
                      onPickReaction(reaction.emoji);
                      onClose();
                    }}
                      style={({ pressed }) => [
                        styles.reactionHit,
                        active && styles.reactionHitActive,
                        pressed && styles.reactionHitPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`React with ${reaction.label}`}
                    >
                      <AnimatedReactionEmoji
                        reaction={reaction}
                        emoji={reaction.emoji}
                        size={30}
                        forceAnimated
                      />
                    </Pressable>
                );
              })}
              <Pressable
                onPress={onMoreReactions}
                style={({ pressed }) => [styles.reactionHit, pressed && styles.reactionHitPressed]}
                accessibilityRole="button"
                accessibilityLabel="More reactions"
              >
                <SmilePlus size={20} color={darkMode ? '#e2e8f0' : '#334155'} strokeWidth={2.2} />
              </Pressable>
            </ScrollView>
          </View>
        ) : null}

        <Animated.View layout={cardLayout} style={[styles.popoverCard, ...cardStyle]}>
          <View style={[styles.tabRow, darkMode && styles.tabRowDark]}>
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={[styles.tab, active && styles.tabActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      darkMode && styles.tabLabelDark,
                      active && styles.tabLabelActive,
                    ]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {tab === 'actions' ? (
            actionsPanel ? (
              <View>
                <View style={styles.subPanelTitleRow}>
                  <Text style={[styles.subPanelTitle, darkMode && styles.menuLabelDark]}>
                    {actionsPanel.title}
                  </Text>
                </View>
                {actionsPanel.content ? (
                  <View style={{ minHeight: actionsBodyH }}>{actionsPanel.content}</View>
                ) : (
                  <View>{renderMenuRows(panelMenuItems)}</View>
                )}
                <Pressable
                  onPress={actionsPanel.onBack}
                  style={({ pressed }) => [styles.subPanelBack, pressed && styles.menuRowActive]}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                >
                  <ChevronLeft
                    size={18}
                    color={darkMode ? '#cbd5e1' : '#475569'}
                    strokeWidth={2.2}
                  />
                  <Text style={[styles.subPanelBackLabel, darkMode && styles.menuLabelDark]}>
                    Back
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View>{renderMenuRows(filteredMenuItems)}</View>
            )
          ) : null}

          {tab === 'views' && showViewsTab ? (
            <View style={styles.viewsBody}>
              <Text style={[styles.viewsCount, darkMode && styles.menuLabelDark]}>
                {typeof viewCount === 'number'
                  ? `${viewCount} view${viewCount === 1 ? '' : 's'}`
                  : '—'}
              </Text>
              {onOpenViews ? (
                <Pressable
                  onPress={() => {
                    onClose();
                    setTimeout(onOpenViews, 0);
                  }}
                  style={({ pressed }) => [styles.viewsBtn, pressed && styles.menuRowActive]}
                >
                  <Eye size={18} color={darkMode ? '#cbd5e1' : '#475569'} strokeWidth={2} />
                  <Text style={[styles.menuLabel, darkMode && styles.menuLabelDark]}>
                    {viewsLabel ?? 'Seen by…'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {tab === 'reactions' && showReactionsTab ? (
            <View style={[styles.reactionsTabBody, { minHeight: reactionsBodyH - REACTIONS_TAB_PAD * 2 }]}>
              <MessageReactionsRow
                entries={messageReactionEntries}
                darkMode={darkMode}
                bubbleTone={bubbleSide}
                forceAnimated
                variant="counts"
                placement="bottom"
                onReact={(emoji) => {
                  onPickReaction(emoji);
                  onClose();
                }}
                onOpenDetails={() => {
                  onClose();
                  if (onOpenReactionDetails) {
                    setTimeout(onOpenReactionDetails, 0);
                  } else {
                    setTimeout(onMoreReactions, 0);
                  }
                }}
              />
            </View>
          ) : null}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  stack: {
    position: 'absolute',
    gap: QUICK_RAIL_GAP,
  },
  quickReactionRail: {
    borderRadius: 22,
    overflow: 'visible',
    borderWidth: StyleSheet.hairlineWidth,
    height: POPOVER_REACTION_STRIP_H,
  },
  quickReactionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    minHeight: POPOVER_REACTION_STRIP_H,
  },
  popoverCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  cardDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.98)',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  cardShadowWeb: {
    boxShadow: '0 10px 36px rgba(15, 23, 42, 0.22)',
  } as object,
  cardShadowNative: {
    ...resolveShadow({
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 18,
    }),
    elevation: 14,
  },
  tabRow: {
    flexDirection: 'row',
    height: POPOVER_TAB_H,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  tabRowDark: {
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: '#229ed9',
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  tabLabelDark: {
    color: '#94a3b8',
  },
  tabLabelActive: {
    color: '#229ed9',
  },
  reactionHit: {
    width: REACTION_HIT,
    height: REACTION_HIT,
    borderRadius: REACTION_HIT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionHitActive: {
    backgroundColor: 'rgba(34, 158, 217, 0.14)',
  },
  reactionHitPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.9 }],
  },
  reactionsTabBody: {
    paddingHorizontal: 10,
    paddingVertical: REACTIONS_TAB_PAD,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
    marginHorizontal: 10,
    marginVertical: 2,
  },
  dividerDark: {
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
  menuRow: {
    minHeight: ROW_MIN_H,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 10,
    paddingLeft: 2,
  },
  menuRowActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
  },
  menuRowDestructive: {
    backgroundColor: 'rgba(185, 28, 28, 0.08)',
  },
  iconPad: {
    width: ICON_W,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
  },
  menuLabelDark: {
    color: '#e2e8f0',
  },
  menuLabelDestructive: {
    color: '#b91c1c',
  },
  viewsBody: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  viewsCount: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
  },
  viewsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  subPanelTitleRow: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148, 163, 184, 0.35)',
  },
  subPanelTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e293b',
  },
  subPanelBack: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(148, 163, 184, 0.35)',
  },
  subPanelBackLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#475569',
  },
});
