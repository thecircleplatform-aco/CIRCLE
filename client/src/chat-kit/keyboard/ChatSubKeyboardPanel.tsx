import React, { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ChatComposerAccessoryPanel,
  type ChatComposerAccessoryPanelProps,
  type SubKeyboardView,
} from '@/components/ChatComposerAccessoryPanel';
import { MEDIA_ATTACH_BOTTOM_NAV_H } from './MediaAttachBottomNav';
import { chatAccessoryPanelHeight } from './useChatKeyboardSlot';
import { ChatMediaKeyboardView } from './ChatMediaKeyboardView';
import { useDraggableAccessoryPanel } from './useDraggableAccessoryPanel';
import {
  keyboardCapsuleSpring,
  keyboardPanelEaseOut,
  KEYBOARD_TAB_ENTER_MS,
  KEYBOARD_TAB_EXIT_MS,
} from './keyboardPanelMotion';
import {
  keyboardShowsRivennTab,
  keyboardShowsStickersTab,
  primaryKeyboardTabLabel,
  type CustomKeyboardCustomization,
} from './customKeyboardConfig';

const tabBodyEnter = FadeIn.duration(KEYBOARD_TAB_ENTER_MS).easing(keyboardPanelEaseOut);
const tabBodyExit = FadeOut.duration(KEYBOARD_TAB_EXIT_MS).easing(keyboardPanelEaseOut);

export type { SubKeyboardView };

export type ChatSubKeyboardPanelProps = {
  darkMode?: boolean;
  connected?: boolean;
  view: SubKeyboardView;
  onViewChange: (view: SubKeyboardView) => void;
  onClose?: () => void;
  onPickChar: (ch: string) => void;
  onPickImage: (uri: string, width: number, height: number) => void;
  onPickVideo: (picked: import('@/lib/videoSend').PickedVideo) => void;
  onSendMediaBatch?: (items: import('./mediaClipTypes').MediaClipRef[]) => void | Promise<void>;
  onAfterMediaPick?: () => void;
  onPickLocation?: () => void | Promise<void>;
  onPickDocument?: () => void | Promise<void>;
  userId?: string | null;
  chatId?: string | null;
  onExpandRivenn?: () => void;
  /** @deprecated Use `keyboardCustomization` instead. */
  accessoryEmojiMode?: 'emoji' | 'studio_commands';
  /** Per-screen keyboard tabs (commands, hidden Rivenn/Stickers, etc.). */
  keyboardCustomization?: CustomKeyboardCustomization | null;
  onPickStudioCommand?: (command: string) => void;
} & Pick<
  ChatComposerAccessoryPanelProps,
  | 'onSendFaceSticker'
  | 'onEddieCoachAsk'
  | 'customStickerPacks'
  | 'onOpenStickerWorkshop'
  | 'onSendCustomSticker'
  | 'favouriteStickerTiles'
  | 'onSendFavouriteSticker'
  | 'onSendEmojiSticker'
  | 'onBootstrapStickerWorkshop'
  | 'onExpandRivenn'
  | 'keyboardCustomization'
  | 'onPickStudioCommand'
>;

type CapsuleTab = 'emoji' | 'eddie' | 'stickers';

const COMPACT_NAV_H = 52;
const DRAG_HANDLE_H = 22;

const CAPSULE_TABS: readonly { key: CapsuleTab; label: string; target: SubKeyboardView }[] = [
  { key: 'emoji', label: 'Emoji', target: 'emoji' },
  { key: 'eddie', label: 'Rivenn', target: 'eddie' },
  { key: 'stickers', label: 'Stickers', target: 'stickers' },
];

function tabForView(view: SubKeyboardView): CapsuleTab {
  if (view === 'eddie') return 'eddie';
  if (view === 'stickers') return 'stickers';
  return 'emoji';
}

function visibleCapsuleTabs(custom?: CustomKeyboardCustomization | null) {
  return CAPSULE_TABS.filter((item) => {
    if (item.key === 'eddie') return keyboardShowsRivennTab(custom);
    if (item.key === 'stickers') return keyboardShowsStickersTab(custom);
    return true;
  });
}

function CapsuleCategoryNav({
  view,
  darkMode,
  onViewChange,
  commandsTabLabel = 'Emoji',
  keyboardCustomization = null,
}: {
  view: SubKeyboardView;
  darkMode: boolean;
  onViewChange: (view: SubKeyboardView) => void;
  commandsTabLabel?: string;
  keyboardCustomization?: CustomKeyboardCustomization | null;
}) {
  const active = tabForView(view);
  const tabs = useMemo(() => visibleCapsuleTabs(keyboardCustomization), [keyboardCustomization]);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.key === active));
  const [barWidth, setBarWidth] = useState(0);
  const pillX = useSharedValue(0);

  const palette = useMemo(
    () => ({
      barBg: darkMode ? '#2c2c2e' : '#f1f5f9',
      pillBg: darkMode ? '#3a3a3c' : '#ffffff',
      text: darkMode ? '#f1f5f9' : '#0f172a',
      muted: darkMode ? '#94a3b8' : '#64748b',
      accent: '#229ED9',
    }),
    [darkMode]
  );

  const tabWidth = barWidth > 0 && tabs.length > 0 ? (barWidth - 6) / tabs.length : 0;

  useEffect(() => {
    if (tabWidth <= 0) return;
    pillX.value = withSpring(activeIndex * tabWidth, keyboardCapsuleSpring);
  }, [activeIndex, pillX, tabWidth]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
    width: tabWidth,
    opacity: tabWidth > 0 ? 1 : 0,
  }));

  const onBarLayout = (e: LayoutChangeEvent) => {
    setBarWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      style={[
        styles.capsuleNavWrap,
        { height: COMPACT_NAV_H, backgroundColor: darkMode ? '#1c1c1e' : '#ffffff' },
      ]}
    >
      <View
        style={[styles.capsuleNavBar, { backgroundColor: palette.barBg }]}
        onLayout={onBarLayout}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            styles.capsulePill,
            {
              backgroundColor: palette.pillBg,
              shadowColor: darkMode ? '#000' : '#0f172a',
            },
            pillStyle,
          ]}
        />
        {tabs.map((item) => {
          const selected = active === item.key;
          const label = item.key === 'emoji' ? commandsTabLabel : item.label;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={label}
              onPress={() => onViewChange(item.target)}
              style={({ pressed }) => [
                styles.capsuleTabCell,
                pressed && { opacity: 0.82 },
              ]}
            >
              <Animated.Text
                style={[
                  styles.capsuleTabLabel,
                  { color: selected ? palette.accent : palette.muted },
                  selected && styles.capsuleTabLabelActive,
                ]}
              >
                {label}
              </Animated.Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function DragHandle({
  darkMode,
  panGesture,
  hint,
}: {
  darkMode: boolean;
  panGesture: ReturnType<typeof useDraggableAccessoryPanel>['panGesture'];
  hint?: string;
}) {
  return (
    <GestureDetector gesture={panGesture}>
      <View style={styles.dragHandle} accessibilityRole="adjustable" accessibilityLabel={hint ?? 'Drag to resize keyboard'}>
        <View style={[styles.dragPill, { backgroundColor: darkMode ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)' }]} />
      </View>
    </GestureDetector>
  );
}

export function ChatSubKeyboardPanel({
  darkMode = false,
  connected = true,
  view,
  onViewChange,
  onClose,
  onPickChar,
  onPickImage,
  onPickVideo,
  onSendMediaBatch,
  onAfterMediaPick,
  onPickLocation,
  onPickDocument,
  onSendFaceSticker,
  onEddieCoachAsk,
  customStickerPacks,
  onOpenStickerWorkshop,
  onSendCustomSticker,
  favouriteStickerTiles,
  onSendFavouriteSticker,
  onSendEmojiSticker,
  onExpandRivenn,
  onBootstrapStickerWorkshop,
  accessoryEmojiMode = 'emoji',
  keyboardCustomization = null,
  onPickStudioCommand,
}: ChatSubKeyboardPanelProps) {
  const effectiveKeyboardCustomization = useMemo(() => {
    if (keyboardCustomization) return keyboardCustomization;
    if (accessoryEmojiMode === 'studio_commands') {
      return { primaryTabMode: 'commands' as const, primaryTabLabel: 'Commands' };
    }
    return null;
  }, [keyboardCustomization, accessoryEmojiMode]);
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [mediaFullscreen, setMediaFullscreen] = useState(false);

  const effectiveView: SubKeyboardView = view === 'home' ? 'emoji' : view;
  const isMediaPanel = effectiveView === 'media';
  const mediaMaxHeight = Math.round(windowHeight - insets.top - 88);

  const { panGesture, panelStyle, resetHeight } = useDraggableAccessoryPanel(
    windowHeight,
    onClose,
    {
      variant: isMediaPanel ? 'media' : 'keyboard',
      maxHeight: isMediaPanel ? mediaMaxHeight : undefined,
      onFullscreenChange: isMediaPanel ? setMediaFullscreen : undefined,
    }
  );

  useEffect(() => {
    resetHeight();
    setMediaFullscreen(false);
  }, [view, resetHeight]);
  const topChromeH = DRAG_HANDLE_H;
  const bottomNavH = isMediaPanel ? MEDIA_ATTACH_BOTTOM_NAV_H : COMPACT_NAV_H;
  const bodyHeight =
    chatAccessoryPanelHeight(windowHeight) - bottomNavH - topChromeH;

  const palette = useMemo(
    () => ({
      surfaceSolid: darkMode ? '#1c1c1e' : '#ffffff',
      border: darkMode ? 'rgba(255,255,255,0.10)' : 'rgba(148, 163, 184, 0.22)',
    }),
    [darkMode]
  );

  const renderBody = () => {
    if (effectiveView === 'media') {
    return (
      <View style={styles.bodyFlex}>
        <ChatMediaKeyboardView
          active
          embedded
          darkMode={darkMode}
          bottomInset={insets.bottom}
          fullscreen={mediaFullscreen}
          onPickImage={onPickImage}
          onPickVideo={onPickVideo}
          onSendBatch={onSendMediaBatch}
          onAfterPick={onAfterMediaPick}
          onPickLocation={onPickLocation}
          onPickDocument={onPickDocument}
        />
      </View>
    );
  }

    if (effectiveView === 'emoji' || effectiveView === 'stickers' || effectiveView === 'eddie') {
      const activeTab =
        effectiveView === 'stickers' ? 'stickers' : effectiveView === 'eddie' ? 'eddie' : 'emoji';
      return (
        <View style={styles.bodyFlex}>
          <ChatComposerAccessoryPanel
            darkMode={darkMode}
            connected={connected}
            activeTab={activeTab}
            onTabChange={(tab) => onViewChange(tab)}
            onClose={() => onViewChange('emoji')}
            embedded
            embeddedBodyHeight={bodyHeight}
            onPickChar={onPickChar}
            onSendFaceSticker={onSendFaceSticker}
            onEddieCoachAsk={onEddieCoachAsk}
            onExpandRivenn={onExpandRivenn}
            onBootstrapStickerWorkshop={onBootstrapStickerWorkshop}
            customStickerPacks={customStickerPacks}
            onOpenStickerWorkshop={onOpenStickerWorkshop}
            onSendCustomSticker={onSendCustomSticker}
            favouriteStickerTiles={favouriteStickerTiles}
            onSendFavouriteSticker={onSendFavouriteSticker}
            onSendEmojiSticker={onSendEmojiSticker}
            accessoryEmojiMode={accessoryEmojiMode}
            keyboardCustomization={effectiveKeyboardCustomization}
            onPickStudioCommand={onPickStudioCommand}
          />
        </View>
      );
    }

    return null;
  };

  return (
    <Animated.View style={[styles.panelStack, panelStyle]}>
      <View
        style={[
          styles.glassCard,
          {
            borderColor: palette.border,
            backgroundColor: palette.surfaceSolid,
          },
        ]}
      >
        {!isMediaPanel ? (
          <DragHandle darkMode={darkMode} panGesture={panGesture} />
        ) : (
          <DragHandle
            darkMode={darkMode}
            panGesture={panGesture}
            hint={mediaFullscreen ? 'Drag down to shrink gallery' : 'Drag up for full gallery'}
          />
        )}
        <View style={styles.bodyFlex}>
          <Animated.View
            key={effectiveView}
            entering={tabBodyEnter}
            exiting={tabBodyExit}
            style={styles.bodyFlex}
          >
            {renderBody()}
          </Animated.View>
        </View>
        {!isMediaPanel ? (
          <>
            <CapsuleCategoryNav
              view={effectiveView}
              darkMode={darkMode}
              onViewChange={onViewChange}
              commandsTabLabel={primaryKeyboardTabLabel(effectiveKeyboardCustomization)}
              keyboardCustomization={effectiveKeyboardCustomization}
            />
            <View style={{ height: insets.bottom }} />
          </>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panelStack: {
    width: '100%',
    backgroundColor: 'transparent',
  },
  /** Full-bleed like OS keyboard; only top corners rounded. */
  glassCard: {
    flex: 1,
    minHeight: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  dragHandle: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dragPill: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  bodyFlex: {
    flex: 1,
    minHeight: 0,
  },
  capsuleNavWrap: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  capsuleNavBar: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 3,
    gap: 2,
    position: 'relative',
  },
  capsulePill: {
    position: 'absolute',
    left: 3,
    top: 3,
    bottom: 3,
    borderRadius: 999,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  capsuleTabCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 999,
    zIndex: 1,
  },
  capsuleTabCellSelected: {},
  capsuleTabLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  capsuleTabLabelActive: {
    fontWeight: '700',
  },
});
