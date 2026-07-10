import { createPortal } from 'react-dom';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageStyle,
  type ViewStyle,
} from 'react-native';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Forward,
  Layers,
  MapPin,
  MessageCircleReply,
  Pin,
  SmilePlus,
  Star,
  Sticker,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';

import ImageCanvasEditor, { type ImageCanvasEdits } from '../drops/ImageCanvasEditor';
import { AnimatedReactionEmoji } from '../chat/AnimatedReactionEmoji';
import { CHAT_REACTION_PACK } from '../../lib/chatReactionPack';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';
import { formatWebViewerTopTime } from './formatViewerTime';
import type { MediaViewerProps, WebGalleryItem } from './types';
import type { ViewerActionId } from './ViewerActions';
import { uploadChatImageAfterEdits } from './uploadChatImageAfterEdits';

/** RN `View` typings omit web wheel / mouse handlers used by Expo Web. */
type WebStageViewProps = React.ComponentProps<typeof View> & {
  onWheel?: (e: { preventDefault?: () => void; nativeEvent?: { deltaY?: number } }) => void;
  onMouseDown?: (e: { nativeEvent?: { clientX?: number; clientY?: number } }) => void;
  onMouseMove?: (e: { nativeEvent?: { clientX?: number; clientY?: number } }) => void;
  onMouseUp?: () => void;
  onMouseLeave?: () => void;
};
const WebStageView = View as unknown as ComponentType<WebStageViewProps>;

const ICON = '#e8e8e8';
const MUTED = 'rgba(248,250,252,0.55)';
const STROKE = 1.85;
const BG = '#070707';
const ACTIVE_RING = '#22D3EE';
const EDGE_NAV_W = 72;
/** Matches header row + border; backdrops and menus anchor below this. */
const WEB_CHROME_HEADER_PX = 64;

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function MenuRow({
  label,
  onPress,
  danger,
  children,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
    >
      <View style={styles.menuRowIcon}>{children}</View>
      <Text style={[styles.menuRowLabel, danger ? styles.menuRowLabelDanger : null]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

export function WebMediaViewer(props: MediaViewerProps) {
  const {
    visible,
    imageUrl,
    thumbnailUrl,
    createdAt,
    messageId,
    imageIndex,
    galleryItems,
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

  const items: WebGalleryItem[] = useMemo(() => {
    if (galleryItems && galleryItems.length > 0) {
      return galleryItems;
    }
    return [{ messageId, imageUrl, thumbnailUrl }];
  }, [galleryItems, messageId, imageUrl, thumbnailUrl]);

  const [carouselIndex, setCarouselIndex] = useState(0);
  const [loadErr, setLoadErr] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [editorOpen, setEditorOpen] = useState(false);

  const { width: winW, height: winH } = useWindowDimensions();
  /** Real browser viewport (RN-web `useWindowDimensions` can be wrong inside chat/shell layouts). */
  const [webViewport, setWebViewport] = useState(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const vv = window.visualViewport;
      return {
        w: Math.max(1, Math.round(vv?.width ?? window.innerWidth)),
        h: Math.max(1, Math.round(vv?.height ?? window.innerHeight)),
      };
    }
    return { w: winW, h: winH };
  });
  const layoutW = Platform.OS === 'web' ? webViewport.w : winW;
  const layoutH = Platform.OS === 'web' ? webViewport.h : winH;
  const thumbScrollRef = useRef<ScrollView | null>(null);
  const THUMB_W = 72;
  const THUMB_GAP = 10;

  const dragRef = useRef(false);
  const lastRef = useRef({ x: 0, y: 0 });

  const safeIndex = Math.min(Math.max(0, carouselIndex), Math.max(0, items.length - 1));
  const current = items[safeIndex] ?? items[0];
  const total = Math.max(1, items.length);
  const humanIndex = safeIndex + 1;

  const fullUri = useMemo(
    () => sanitizePublicMediaUrl(current.imageUrl) || current.imageUrl,
    [current.imageUrl]
  );
  const thumb = current.thumbnailUrl
    ? sanitizePublicMediaUrl(current.thumbnailUrl) || current.thumbnailUrl
    : fullUri;

  const editSourceRef = useRef(fullUri);
  useEffect(() => {
    editSourceRef.current = fullUri;
  }, [fullUri]);

  const showEdit = !isSticker && total < 2;

  useEffect(() => {
    if (!visible) return;
    const zeroBased =
      typeof imageIndex === 'number' && imageIndex >= 1 && total > 0
        ? Math.min(imageIndex - 1, total - 1)
        : 0;
    setCarouselIndex(zeroBased);
    setLoadErr(false);
    setReactionsOpen(false);
    setActionsMenuOpen(false);
    setEditorOpen(false);
    setScale(1);
    setTx(0);
    setTy(0);
  }, [visible, imageIndex, total]);

  useEffect(() => {
    setCarouselIndex((i) => clamp(i, 0, Math.max(0, items.length - 1)));
  }, [items.length]);

  useEffect(() => {
    if (!visible || typeof document === 'undefined') {
      return;
    }
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const sync = () => {
      const vv = window.visualViewport;
      setWebViewport({
        w: Math.max(1, Math.round(vv?.width ?? window.innerWidth)),
        h: Math.max(1, Math.round(vv?.height ?? window.innerHeight)),
      });
    };
    sync();
    window.addEventListener('resize', sync);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    return () => {
      window.removeEventListener('resize', sync);
      vv?.removeEventListener('resize', sync);
      vv?.removeEventListener('scroll', sync);
    };
  }, [visible]);

  /** Keep active thumbnail in view */
  useEffect(() => {
    if (!visible || total < 2) return;
    const cell = THUMB_W + THUMB_GAP;
    const target = safeIndex * cell - layoutW * 0.35 + THUMB_W / 2;
    const x = Math.max(0, target);
    requestAnimationFrame(() => {
      thumbScrollRef.current?.scrollTo({ x, y: 0, animated: true });
    });
  }, [visible, safeIndex, total, layoutW]);

  const goPrev = useCallback(() => {
    if (items.length < 2) return;
    setCarouselIndex((i) => (i - 1 + items.length) % items.length);
    setScale(1);
    setTx(0);
    setTy(0);
    setLoadErr(false);
  }, [items.length]);

  const goNext = useCallback(() => {
    if (items.length < 2) return;
    setCarouselIndex((i) => (i + 1) % items.length);
    setScale(1);
    setTx(0);
    setTy(0);
    setLoadErr(false);
  }, [items.length]);

  useEffect(() => {
    if (!visible || typeof window === 'undefined') {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (reactionsOpen) {
          setReactionsOpen(false);
          return;
        }
        if (actionsMenuOpen) {
          setActionsMenuOpen(false);
          return;
        }
        onClose();
        return;
      }
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setScale((s) => clamp(s * 1.15, 1, 5));
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setScale((s) => clamp(s / 1.15, 1, 5));
      }
      if (items.length > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      }
      if (items.length > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, onClose, items.length, goPrev, goNext, reactionsOpen, actionsMenuOpen]);

  const onWheel = useCallback((e: { preventDefault?: () => void; nativeEvent?: { deltaY?: number } }) => {
    e.preventDefault?.();
    const dy = e.nativeEvent?.deltaY ?? 0;
    setScale((s) => clamp(s + (dy > 0 ? -0.1 : 0.1), 1, 5));
  }, []);

  const onMouseDown = useCallback(
    (e: { nativeEvent?: { clientX?: number; clientY?: number } }) => {
      if (scale <= 1) return;
      dragRef.current = true;
      lastRef.current = {
        x: e.nativeEvent?.clientX ?? 0,
        y: e.nativeEvent?.clientY ?? 0,
      };
    },
    [scale]
  );

  const onMouseMove = useCallback((e: { nativeEvent?: { clientX?: number; clientY?: number } }) => {
    if (!dragRef.current) return;
    const x = e.nativeEvent?.clientX ?? 0;
    const y = e.nativeEvent?.clientY ?? 0;
    const dx = x - lastRef.current.x;
    const dy = y - lastRef.current.y;
    lastRef.current = { x, y };
    setTx((v) => v + dx);
    setTy((v) => v + dy);
  }, []);

  const endDrag = useCallback(() => {
    dragRef.current = false;
  }, []);

  const topTime = useMemo(() => formatWebViewerTopTime(createdAt), [createdAt]);

  const dispatchAction = useCallback(
    (id: ViewerActionId) => {
      const mid = current.messageId;
      if (id !== 'react') {
        setReactionsOpen(false);
      }
      switch (id) {
        case 'goTo':
          onGoToMessage(mid);
          onClose();
          break;
        case 'reply':
          onReply(mid);
          onClose();
          break;
        case 'react':
          setReactionsOpen((v) => !v);
          break;
        case 'star':
          onStar(mid);
          break;
        case 'pin':
          onPin(mid);
          break;
        case 'forward':
          onForward(mid);
          break;
        case 'download':
          void onDownload(mid, fullUri);
          break;
        default:
          break;
      }
    },
    [current.messageId, fullUri, onClose, onDownload, onForward, onGoToMessage, onPin, onReply, onStar]
  );

  const pickReaction = useCallback(
    (emoji: string) => {
      onReact(current.messageId, emoji);
      setReactionsOpen(false);
    },
    [current.messageId, onReact]
  );

  const handleEditorSave = useCallback(
    async (edits: ImageCanvasEdits) => {
      try {
        const { publicUrl } = await uploadChatImageAfterEdits(editSourceRef.current, edits);
        onImageEdited?.(current.messageId, publicUrl);
        setEditorOpen(false);
      } catch (e) {
        Alert.alert('Edit failed', e instanceof Error ? e.message : String(e));
      }
    },
    [current.messageId, onImageEdited]
  );

  if (!visible || typeof document === 'undefined') {
    return null;
  }

  const stageWeb = { cursor: scale > 1 ? ('grabbing' as const) : ('zoom-in' as const) } as unknown as ViewStyle;
  const headerH = WEB_CHROME_HEADER_PX;
  const thumbStripH = total > 1 ? 108 : 0;
  const hintH = 28;
  const maxImgW = Math.max(200, layoutW - 24);
  const maxImgH = Math.max(
    200,
    layoutH - headerH - thumbStripH - hintH - (total > 1 ? 8 : 0) - 20
  );
  const imageSize: ImageStyle = {
    width: maxImgW,
    height: maxImgH,
  };

  const navDisabled = items.length < 2;
  const edgeNavActive = !navDisabled && scale <= 1.02;

  const tree = (
    <View style={[styles.root, Platform.OS === 'web' ? styles.rootWeb : null]}>
      <View style={[styles.column, Platform.OS === 'web' ? styles.columnWeb : null]}>
        {/* Top: close + context + hint */}
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close viewer"
            onPress={onClose}
            style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
          >
            <X color={ICON} size={26} strokeWidth={2} />
          </Pressable>
          <View style={styles.headerMid}>
            <Text style={styles.headerTime} numberOfLines={1}>
              {topTime}
            </Text>
            {!navDisabled ? (
              <Text style={styles.headerSub} numberOfLines={2}>
                Photo {humanIndex} of {total} · ← → or side arrows — actions in ↓
              </Text>
            ) : (
              <Text style={styles.headerSub} numberOfLines={2}>
                Tap ↓ for reply, save, react, and more · zoom & keys in the line below
              </Text>
            )}
          </View>
          <View style={styles.headerActionsWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Download"
              onPress={() => {
                setActionsMenuOpen(false);
                dispatchAction('download');
              }}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.closeBtnPressed]}
            >
              <Download color={ICON} size={22} strokeWidth={STROKE} />
            </Pressable>
            {showEdit ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit in studio"
                onPress={() => {
                  setActionsMenuOpen(false);
                  setEditorOpen(true);
                }}
                style={({ pressed }) => [styles.headerIconBtn, pressed && styles.closeBtnPressed]}
              >
                <Layers color={ICON} size={22} strokeWidth={STROKE} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionsMenuOpen ? 'Close actions menu' : 'Open actions menu'}
              accessibilityState={{ expanded: actionsMenuOpen }}
              onPress={() => setActionsMenuOpen((o) => !o)}
              style={({ pressed }) => [
                styles.headerIconBtn,
                pressed && styles.closeBtnPressed,
                actionsMenuOpen && styles.headerIconBtnActive,
              ]}
            >
              {actionsMenuOpen ? (
                <ChevronUp color={ICON} size={22} strokeWidth={STROKE} />
              ) : (
                <ChevronDown color={ICON} size={22} strokeWidth={STROKE} />
              )}
            </Pressable>
          </View>
        </View>

        {/* Stage row: wide edge targets + image */}
        <View style={styles.stageRow}>
          {edgeNavActive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous image"
              onPress={goPrev}
              style={({ pressed }) => [styles.edgeNav, pressed && styles.edgeNavPressed]}
            >
              <View style={styles.edgeNavInner}>
                <ChevronLeft color="#fafafa" size={28} strokeWidth={2.2} />
              </View>
            </Pressable>
          ) : (
            <View style={{ width: 12 }} />
          )}

          <View style={styles.stageCenter}>
            <WebStageView
              style={[styles.stage, stageWeb]}
              onWheel={onWheel}
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={endDrag}
              onMouseLeave={endDrag}
            >
              {loadErr ? (
                <Text style={styles.err}>Could not load image</Text>
              ) : (
                <View
                  style={[
                    styles.zoomWrap,
                    { transform: [{ translateX: tx }, { translateY: ty }, { scale }] },
                  ]}
                >
                  <Image
                    source={{ uri: fullUri }}
                    placeholder={{ uri: thumb }}
                    style={[styles.image, imageSize]}
                    contentFit="contain"
                    transition={80}
                    onError={() => setLoadErr(true)}
                    accessibilityLabel="Full image"
                  />
                </View>
              )}
            </WebStageView>
          </View>

          {edgeNavActive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next image"
              onPress={goNext}
              style={({ pressed }) => [styles.edgeNav, styles.edgeNavRight, pressed && styles.edgeNavPressed]}
            >
              <View style={styles.edgeNavInner}>
                <ChevronRight color="#fafafa" size={28} strokeWidth={2.2} />
              </View>
            </Pressable>
          ) : (
            <View style={{ width: 12 }} />
          )}
        </View>

        <Text style={styles.hint} numberOfLines={2}>
          {navDisabled
            ? 'Wheel or + / − keys to zoom. Drag image when zoomed. Esc closes menus, then the viewer.'
            : 'Use the side arrows, keyboard ← →, or the thumbnails below. Esc closes menus, then the viewer.'}
        </Text>

        {total > 1 ? (
          <View style={styles.thumbStrip}>
            <Text style={styles.thumbCaption}>
              Gallery · tap a thumbnail ({humanIndex} / {total})
            </Text>
            <ScrollView
              ref={thumbScrollRef}
              horizontal
              showsHorizontalScrollIndicator
              contentContainerStyle={[
                styles.thumbScrollInner,
                total <= 4 ? styles.thumbScrollInnerFew : null,
              ]}
            >
              {items.map((it, idx) => {
                const tUri = it.thumbnailUrl
                  ? sanitizePublicMediaUrl(it.thumbnailUrl) || it.thumbnailUrl
                  : sanitizePublicMediaUrl(it.imageUrl) || it.imageUrl;
                const active = idx === safeIndex;
                return (
                  <Pressable
                    key={`${it.messageId}-${idx}`}
                    onPress={() => {
                      setCarouselIndex(idx);
                      setScale(1);
                      setTx(0);
                      setTy(0);
                      setLoadErr(false);
                    }}
                    style={[styles.thumbCell, active && styles.thumbCellActive]}
                    accessibilityRole="imagebutton"
                    accessibilityLabel={active ? `Current image ${idx + 1} of ${total}` : `Show image ${idx + 1}`}
                  >
                    <Image
                      source={{ uri: tUri }}
                      style={styles.thumbImg}
                      contentFit="cover"
                      transition={80}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {actionsMenuOpen ? (
          <>
            <Pressable
              accessibilityLabel="Dismiss actions menu"
              onPress={() => setActionsMenuOpen(false)}
              style={[styles.menuBackdrop, { top: WEB_CHROME_HEADER_PX }]}
            />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={[
                styles.actionsMenu,
                { top: WEB_CHROME_HEADER_PX + 2, maxHeight: Math.min(Math.round(layoutH * 0.52), 420) },
              ]}
              contentContainerStyle={styles.actionsMenuInner}
            >
              <MenuRow
                label="Reply"
                onPress={() => {
                  setActionsMenuOpen(false);
                  dispatchAction('reply');
                }}
              >
                <MessageCircleReply color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label="In chat"
                onPress={() => {
                  setActionsMenuOpen(false);
                  dispatchAction('goTo');
                }}
              >
                <MapPin color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label={isStarred ? 'Unfavourite' : 'Favourite'}
                onPress={() => {
                  setActionsMenuOpen(false);
                  dispatchAction('star');
                }}
              >
                <Star
                  color={isStarred ? '#fbbf24' : ICON}
                  size={20}
                  strokeWidth={STROKE}
                  fill={isStarred ? '#fbbf24' : 'transparent'}
                />
              </MenuRow>
              {showEdit ? (
                <MenuRow
                  label="Edit in studio"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    setEditorOpen(true);
                  }}
                >
                  <Layers color={ICON} size={20} strokeWidth={STROKE} />
                </MenuRow>
              ) : null}
              <MenuRow
                label="Pin"
                onPress={() => {
                  setActionsMenuOpen(false);
                  dispatchAction('pin');
                }}
              >
                <Pin color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label="Forward"
                onPress={() => {
                  setActionsMenuOpen(false);
                  dispatchAction('forward');
                }}
              >
                <Forward color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label="React"
                onPress={() => {
                  setActionsMenuOpen(false);
                  setReactionsOpen(true);
                }}
              >
                <SmilePlus color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label="Zoom in"
                onPress={() => {
                  setActionsMenuOpen(false);
                  setScale((s) => clamp(s * 1.25, 1, 5));
                }}
              >
                <ZoomIn color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              <MenuRow
                label="Zoom out"
                onPress={() => {
                  setActionsMenuOpen(false);
                  setScale((s) => clamp(s / 1.25, 1, 5));
                }}
              >
                <ZoomOut color={ICON} size={20} strokeWidth={STROKE} />
              </MenuRow>
              {isSticker && onAddStickerToLibrary ? (
                <MenuRow
                  label="Save sticker"
                  onPress={() => {
                    setActionsMenuOpen(false);
                    void onAddStickerToLibrary(fullUri);
                  }}
                >
                  <Sticker color="#a7f3d0" size={20} strokeWidth={STROKE} />
                </MenuRow>
              ) : null}
              {isSticker && onRemoveStickerFromLibrary ? (
                <MenuRow
                  label="Remove from library"
                  danger
                  onPress={() => {
                    setActionsMenuOpen(false);
                    void onRemoveStickerFromLibrary(fullUri);
                  }}
                >
                  <Trash2 color="#fca5a5" size={20} strokeWidth={STROKE} />
                </MenuRow>
              ) : null}
            </ScrollView>
          </>
        ) : null}

        {reactionsOpen ? (
          <View
            style={[styles.reactionPopover, { top: Math.max(8, WEB_CHROME_HEADER_PX - 2) }]}
            pointerEvents="box-none"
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
                  style={styles.emojiHit}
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
    </View>
  );

  return (
    <>
      {createPortal(tree, document.body)}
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
  root: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2147483000,
    backgroundColor: BG,
  },
  /** Force full browser viewport when portaled (chat shell can confuse RN-web flex). */
  rootWeb: {
    // @ts-expect-error CSS units on web
    width: '100vw',
    // @ts-expect-error CSS units on web
    maxWidth: '100vw',
    // @ts-expect-error CSS units on web
    minHeight: '100vh',
    // @ts-expect-error CSS units on web
    height: '100vh',
  },
  column: {
    flex: 1,
    minHeight: 0,
    position: 'relative',
  },
  columnWeb: {
    // @ts-expect-error CSS units on web
    width: '100%',
    // @ts-expect-error CSS units on web
    minHeight: '100%',
    alignSelf: 'stretch',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 10,
    paddingVertical: 10,
    minHeight: WEB_CHROME_HEADER_PX,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    gap: 8,
    zIndex: 50,
    backgroundColor: BG,
  },
  closeBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnPressed: {
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  headerIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconBtnActive: {
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
  },
  headerActionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  menuBackdrop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 60,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  actionsMenu: {
    position: 'absolute',
    right: 8,
    zIndex: 70,
    width: 280,
    borderRadius: 12,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  actionsMenuInner: {
    paddingVertical: 6,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  menuRowPressed: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  menuRowIcon: {
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuRowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(248,250,252,0.92)',
  },
  menuRowLabelDanger: {
    color: '#fca5a5',
  },
  headerMid: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  headerTime: {
    fontSize: 15,
    fontWeight: '600',
    color: '#e4e4e7',
    letterSpacing: 0.15,
  },
  headerSub: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '500',
    color: MUTED,
    lineHeight: 16,
  },
  reactionPopover: {
    position: 'absolute',
    right: 12,
    zIndex: 80,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    minWidth: 260,
  },
  reactionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(248,250,252,0.65)',
    marginBottom: 8,
    textAlign: 'center',
  },
  reactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  emojiHit: {
    padding: 6,
  },
  emoji: {
    fontSize: 26,
  },
  stageRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: 0,
  },
  edgeNav: {
    width: EDGE_NAV_W,
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(12,12,12,0.88)',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  edgeNavRight: {
    borderRightWidth: 0,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(255,255,255,0.08)',
  },
  edgeNavPressed: {
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
  },
  edgeNavInner: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCenter: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
  },
  zoomWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    backgroundColor: 'transparent',
  },
  err: {
    color: '#fecaca',
    fontSize: 15,
    fontWeight: '600',
  },
  hint: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    fontSize: 12,
    fontWeight: '500',
    color: 'rgba(248,250,252,0.42)',
    textAlign: 'center',
    lineHeight: 16,
  },
  thumbStrip: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#050505',
    paddingTop: 8,
    paddingBottom: 12,
  },
  thumbCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: MUTED,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  thumbScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    minHeight: 76,
  },
  thumbScrollInnerFew: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  thumbCell: {
    width: 72,
    height: 72,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  thumbCellActive: {
    borderColor: ACTIVE_RING,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
});
