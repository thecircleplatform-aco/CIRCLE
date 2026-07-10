import { BlurChrome } from '../ui/BlurChrome';
import { Image } from 'expo-image';
import { Sticker, Trash2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  clamp,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AnimatedReactionEmoji } from '../chat/AnimatedReactionEmoji';
import { CHAT_REACTION_PACK } from '../../lib/chatReactionPack';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';
import ImageCanvasEditor, { type ImageCanvasEdits } from '../drops/ImageCanvasEditor';
import { formatViewerHeaderTime } from './formatViewerTime';
import type { MediaViewerProps } from './types';
import { uploadChatImageAfterEdits } from './uploadChatImageAfterEdits';
import { ViewerActions, type ViewerActionId } from './ViewerActions';
import { ViewerHeader } from './ViewerHeader';

const { width: WIN_W, height: WIN_H } = Dimensions.get('window');
const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function MobileMediaViewer(props: MediaViewerProps) {
  const {
    visible,
    imageUrl,
    thumbnailUrl,
    senderName,
    createdAt,
    messageId,
    imageIndex,
    imageTotal,
    isSticker = false,
    isStarred = false,
    onClose,
    onGoToMessage,
    onReply,
    onReact,
    onStar,
    onPin,
    onForward,
    onDownload,
    onImageEdited,
    onAddStickerToLibrary,
    onRemoveStickerFromLibrary,
  } = props;

  const insets = useSafeAreaInsets();
  const [loadErr, setLoadErr] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [stickerBusy, setStickerBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const fullUri = useMemo(
    () => sanitizePublicMediaUrl(imageUrl) || imageUrl,
    [imageUrl]
  );
  const editSourceRef = useRef(fullUri);
  useEffect(() => {
    editSourceRef.current = fullUri;
  }, [fullUri]);

  const showEdit = useMemo(
    () => !isSticker && !(typeof imageTotal === 'number' && imageTotal > 1),
    [isSticker, imageTotal]
  );
  const thumb = thumbnailUrl
    ? sanitizePublicMediaUrl(thumbnailUrl) || thumbnailUrl
    : fullUri;

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const dismissY = useSharedValue(0);
  const panOriginTX = useSharedValue(0);
  const panOriginTY = useSharedValue(0);

  const resetTransform = useCallback(() => {
    scale.value = withSpring(1);
    savedScale.value = 1;
    tx.value = withSpring(0);
    ty.value = withSpring(0);
    dismissY.value = 0;
  }, [dismissY, savedScale, scale, tx, ty]);

  useEffect(() => {
    if (visible) {
      setLoadErr(false);
      setReactionsOpen(false);
      setEditorOpen(false);
      scale.value = 1;
      savedScale.value = 1;
      tx.value = 0;
      ty.value = 0;
      dismissY.value = 0;
    }
  }, [visible, dismissY, savedScale, scale, tx, ty]);

  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .onUpdate((e) => {
          'worklet';
          const next = clamp(savedScale.value * e.scale, MIN_SCALE, MAX_SCALE);
          scale.value = next;
        })
        .onEnd(() => {
          'worklet';
          savedScale.value = scale.value;
          if (scale.value < 1.04) {
            scale.value = withSpring(1);
            savedScale.value = 1;
            tx.value = withSpring(0);
            ty.value = withSpring(0);
          }
        }),
    [savedScale, scale, tx, ty]
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .onStart(() => {
          'worklet';
          panOriginTX.value = tx.value;
          panOriginTY.value = ty.value;
        })
        .onUpdate((e) => {
          'worklet';
          if (scale.value > 1.05) {
            tx.value = panOriginTX.value + e.translationX;
            ty.value = panOriginTY.value + e.translationY;
          } else {
            dismissY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          'worklet';
          if (scale.value <= 1.05) {
            if (e.translationY > 110) {
              runOnJS(onClose)();
            }
            dismissY.value = withSpring(0);
          }
        }),
    [dismissY, onClose, panOriginTX, panOriginTY, scale, tx, ty]
  );

  const doubleTap = useMemo(
    () =>
      Gesture.Tap()
        .numberOfTaps(2)
        .maxDuration(280)
        .onEnd(() => {
          'worklet';
          if (scale.value > 1.15) {
            scale.value = withSpring(1);
            savedScale.value = 1;
            tx.value = withSpring(0);
            ty.value = withSpring(0);
          } else {
            scale.value = withSpring(2.35);
            savedScale.value = 2.35;
          }
        }),
    [savedScale, scale, tx, ty]
  );

  const composed = useMemo(
    () => Gesture.Simultaneous(Gesture.Simultaneous(pinch, pan), doubleTap),
    [doubleTap, pan, pinch]
  );

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: tx.value },
      { translateY: ty.value + dismissY.value },
      { scale: scale.value },
    ],
  }));

  const subtitle = formatViewerHeaderTime(createdAt);

  const onAction = useCallback(
    (id: ViewerActionId) => {
      setReactionsOpen(false);
      switch (id) {
        case 'goTo':
          onGoToMessage(messageId);
          onClose();
          break;
        case 'reply':
          onReply(messageId);
          onClose();
          break;
        case 'react':
          setReactionsOpen((v) => !v);
          break;
        case 'star':
          onStar(messageId);
          break;
        case 'edit':
          setEditorOpen(true);
          break;
        case 'pin':
          onPin(messageId);
          break;
        case 'forward':
          onForward(messageId);
          break;
        case 'download':
          void onDownload(messageId, fullUri);
          break;
        default:
          break;
      }
    },
    [
      fullUri,
      messageId,
      onClose,
      onDownload,
      onForward,
      onGoToMessage,
      onPin,
      onReply,
      onStar,
    ]
  );

  const pickReaction = useCallback(
    (emoji: string) => {
      onReact(messageId, emoji);
      setReactionsOpen(false);
    },
    [messageId, onReact]
  );

  const runStickerAdd = useCallback(async () => {
    if (!onAddStickerToLibrary || stickerBusy) return;
    setStickerBusy(true);
    try {
      await onAddStickerToLibrary(fullUri);
    } finally {
      setStickerBusy(false);
    }
  }, [fullUri, onAddStickerToLibrary, stickerBusy]);

  const runStickerRemove = useCallback(async () => {
    if (!onRemoveStickerFromLibrary || stickerBusy) return;
    setStickerBusy(true);
    try {
      await onRemoveStickerFromLibrary(fullUri);
    } finally {
      setStickerBusy(false);
    }
  }, [fullUri, onRemoveStickerFromLibrary, stickerBusy]);

  const handleEditorSave = useCallback(
    async (edits: ImageCanvasEdits) => {
      try {
        const { publicUrl } = await uploadChatImageAfterEdits(editSourceRef.current, edits);
        onImageEdited?.(messageId, publicUrl);
        setEditorOpen(false);
      } catch (e) {
        Alert.alert('Edit failed', e instanceof Error ? e.message : String(e));
      }
    },
    [messageId, onImageEdited]
  );

  return (
    <>
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <StatusBar style="light" />
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.backdrop, { paddingTop: insets.top }]}>
          <BlurChrome intensity={55} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={styles.darkFill} />

          <ViewerHeader
            senderName={senderName}
            subtitle={subtitle}
            imageIndex={imageIndex}
            imageTotal={imageTotal}
            onClose={onClose}
            compact
          />

          <GestureDetector gesture={composed}>
            <Animated.View style={[styles.stage, imageStyle]}>
              <Pressable style={styles.stageInner} onLongPress={resetTransform}>
                {loadErr ? (
                  <Text style={styles.err}>Could not load image</Text>
                ) : (
                  <Image
                    source={{ uri: fullUri }}
                    placeholder={{ uri: thumb }}
                    style={styles.image}
                    contentFit="contain"
                    transition={220}
                    cachePolicy="memory-disk"
                    onError={() => setLoadErr(true)}
                    accessibilityLabel="Full screen image"
                  />
                )}
              </Pressable>
            </Animated.View>
          </GestureDetector>

          {!loadErr ? (
            <Text style={styles.hint}>Pinch to zoom · drag to pan · swipe down to close</Text>
          ) : null}

          <BlurChrome
            intensity={70}
            tint="dark"
            style={[styles.footerBlur, { paddingBottom: Math.max(insets.bottom, 14) }]}
          >
            {isSticker && (onAddStickerToLibrary || onRemoveStickerFromLibrary) ? (
              <View style={styles.stickerBar}>
                {onAddStickerToLibrary ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add to my stickers"
                    disabled={stickerBusy}
                    onPress={() => void runStickerAdd()}
                    style={({ pressed }) => [
                      styles.stickerBarBtn,
                      pressed && !stickerBusy && styles.stickerBarBtnPressed,
                      stickerBusy && styles.stickerBarBtnDisabled,
                    ]}
                  >
                    {stickerBusy ? (
                      <ActivityIndicator color="#a7f3d0" size="small" />
                    ) : (
                      <>
                        <Sticker color="#a7f3d0" size={22} strokeWidth={2} />
                        <Text style={styles.stickerBarTxt}>Add</Text>
                      </>
                    )}
                  </Pressable>
                ) : null}
                {onRemoveStickerFromLibrary ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Remove from my stickers"
                    disabled={stickerBusy}
                    onPress={() => void runStickerRemove()}
                    style={({ pressed }) => [
                      styles.stickerBarBtn,
                      pressed && !stickerBusy && styles.stickerBarBtnPressed,
                      stickerBusy && styles.stickerBarBtnDisabled,
                    ]}
                  >
                    <Trash2 color="#fca5a5" size={22} strokeWidth={2} />
                    <Text style={styles.stickerBarTxt}>Remove</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <ViewerActions
              variant="mobile"
              onAction={onAction}
              starFilled={isStarred}
              showEdit={showEdit}
            />
          </BlurChrome>

          {reactionsOpen ? (
            <View
              style={[
                styles.reactionSheet,
                { bottom: Math.max(insets.bottom, 12) + 96 },
              ]}
            >
              <Text style={styles.reactionTitle}>React</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.reactionRow}
              >
                {CHAT_REACTION_PACK.map((reaction) => (
                  <Pressable
                    key={reaction.id}
                    onPress={() => pickReaction(reaction.emoji)}
                    style={styles.reactionHit}
                    accessibilityRole="button"
                    accessibilityLabel={`React with ${reaction.label}`}
                  >
                    <AnimatedReactionEmoji reaction={reaction} size={36} />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </GestureHandlerRootView>
    </Modal>
    <ImageCanvasEditor
      visible={editorOpen}
      imageUrl={editorOpen ? fullUri : null}
      onClose={() => setEditorOpen(false)}
      onSave={(edits) => void handleEditorSave(edits)}
      features="studio"
    />
    </>
  );
}

const styles = StyleSheet.create({
  stickerBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 8,
    paddingBottom: 6,
    paddingHorizontal: 12,
  },
  stickerBarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  stickerBarBtnPressed: {
    opacity: 0.82,
  },
  stickerBarBtnDisabled: {
    opacity: 0.45,
  },
  stickerBarTxt: {
    color: 'rgba(248,250,252,0.92)',
    fontSize: 15,
    fontWeight: '700',
  },
  root: {
    flex: 1,
    backgroundColor: '#020617',
  },
  backdrop: {
    flex: 1,
  },
  darkFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  stageInner: {
    width: WIN_W,
    height: WIN_H * 0.62,
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: WIN_W,
    height: WIN_H * 0.62,
  },
  err: {
    color: '#fecaca',
    fontSize: 15,
    fontWeight: '600',
  },
  hint: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(248,250,252,0.45)',
    paddingHorizontal: 24,
    paddingBottom: 6,
  },
  footerBlur: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  reactionSheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  reactionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(248,250,252,0.7)',
    marginBottom: 8,
    textAlign: 'center',
  },
  reactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  reactionHit: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  reactionEmoji: {
    fontSize: 28,
  },
});
