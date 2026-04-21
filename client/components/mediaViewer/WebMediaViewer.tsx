import { createPortal } from 'react-dom';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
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
  ChevronLeft,
  ChevronRight,
  Download,
  Forward,
  MapPin,
  MessageCircleReply,
  Pin,
  Search,
  SmilePlus,
  Star,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';

import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';
import { formatWebViewerTopTime } from './formatViewerTime';
import type { MediaViewerProps, WebGalleryItem } from './types';
import type { ViewerActionId } from './ViewerActions';

/** RN `View` typings omit web wheel / mouse handlers used by Expo Web. */
type WebStageViewProps = React.ComponentProps<typeof View> & {
  onWheel?: (e: { preventDefault?: () => void; nativeEvent?: { deltaY?: number } }) => void;
  onMouseDown?: (e: { nativeEvent?: { clientX?: number; clientY?: number } }) => void;
  onMouseMove?: (e: { nativeEvent?: { clientX?: number; clientY?: number } }) => void;
  onMouseUp?: () => void;
  onMouseLeave?: () => void;
};
const WebStageView = View as unknown as ComponentType<WebStageViewProps>;

const ICON = '#e5e5e5';
const ICON_DIM = 'rgba(229, 229, 229, 0.35)';
const STROKE = 1.85;
const BG = '#0a0a0a';
const ACTIVE_RING = '#22D3EE';

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function IconBtn({
  label,
  onPress,
  children,
  disabled,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      onPress={disabled ? undefined : onPress}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      style={({ pressed }) => [
        toolbarStyles.iconHit,
        pressed && !disabled && toolbarStyles.iconHitPressed,
        disabled && toolbarStyles.iconHitDisabled,
      ]}
    >
      <View style={toolbarStyles.glyph}>{children}</View>
    </Pressable>
  );
}

function ZoomCircleBtn({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [toolbarStyles.zoomRing, pressed && toolbarStyles.iconHitPressed]}
    >
      <View style={toolbarStyles.glyph}>{children}</View>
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
    onClose,
    onGoToMessage,
    onReply,
    onReact,
    onStar,
    onPin,
    onForward,
    onDownload,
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
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);

  const { width: winW, height: winH } = useWindowDimensions();

  const dragRef = useRef(false);
  const lastRef = useRef({ x: 0, y: 0 });

  const safeIndex = Math.min(Math.max(0, carouselIndex), Math.max(0, items.length - 1));
  const current = items[safeIndex] ?? items[0];

  const fullUri = useMemo(
    () => sanitizePublicMediaUrl(current.imageUrl) || current.imageUrl,
    [current.imageUrl]
  );
  const thumb = current.thumbnailUrl
    ? sanitizePublicMediaUrl(current.thumbnailUrl) || current.thumbnailUrl
    : fullUri;

  useEffect(() => {
    if (!visible) return;
    const total = items.length > 0 ? items.length : 1;
    const zeroBased =
      typeof imageIndex === 'number' && imageIndex >= 1 && total > 0
        ? Math.min(imageIndex - 1, total - 1)
        : 0;
    setCarouselIndex(zeroBased);
    setLoadErr(false);
    setReactionsOpen(false);
    setScale(1);
    setTx(0);
    setTy(0);
  }, [visible, imageIndex, items.length]);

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
  }, [visible, onClose, items.length, goPrev, goNext]);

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
      setReactionsOpen(false);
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

  if (!visible || typeof document === 'undefined') {
    return null;
  }

  const stageWeb = { cursor: 'grab' } as unknown as ViewStyle;
  const topBarH = 64;
  const thumbStripH = 100;
  const maxImgW = Math.max(280, winW - 140);
  const maxImgH = Math.max(240, winH - topBarH - thumbStripH - 32);
  const imageSize: ImageStyle = {
    width: maxImgW,
    height: maxImgH,
  };

  const navDisabled = items.length < 2;

  const tree = (
    <View style={layoutStyles.root}>
      <View style={layoutStyles.column}>
        {/* Top bar: avatar + time (no name until auth) | toolbar */}
        <View style={layoutStyles.topBar}>
          <View style={layoutStyles.topLeft}>
            <View style={layoutStyles.avatar}>
              <User color="#737373" size={22} strokeWidth={STROKE} />
            </View>
            <Text style={textStyles.topTime} numberOfLines={1}>
              {topTime}
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={layoutStyles.toolbarScroll}
            contentContainerStyle={layoutStyles.toolbarScrollInner}
          >
            <IconBtn label="Search" onPress={() => {}}>
              <Search color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <ZoomCircleBtn label="Zoom in" onPress={() => setScale((s) => clamp(s * 1.2, 1, 5))}>
              <ZoomIn color={ICON} size={18} strokeWidth={STROKE} />
            </ZoomCircleBtn>
            <ZoomCircleBtn label="Zoom out" onPress={() => setScale((s) => clamp(s / 1.2, 1, 5))}>
              <ZoomOut color={ICON} size={18} strokeWidth={STROKE} />
            </ZoomCircleBtn>
            <IconBtn label="Go to message" onPress={() => dispatchAction('goTo')}>
              <MapPin color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Reply" onPress={() => dispatchAction('reply')}>
              <MessageCircleReply color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Star" onPress={() => dispatchAction('star')}>
              <Star color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Pin" onPress={() => dispatchAction('pin')}>
              <Pin color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="React" onPress={() => dispatchAction('react')}>
              <SmilePlus color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Forward" onPress={() => dispatchAction('forward')}>
              <Forward color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Download" onPress={() => dispatchAction('download')}>
              <Download color={ICON} size={22} strokeWidth={STROKE} />
            </IconBtn>
            <IconBtn label="Close" onPress={onClose}>
              <X color={ICON} size={24} strokeWidth={STROKE + 0.2} />
            </IconBtn>
          </ScrollView>
        </View>

        {reactionsOpen ? (
          <View style={layoutStyles.reactionPopover} pointerEvents="box-none">
            <Text style={textStyles.reactionTitle}>React</Text>
            <View style={layoutStyles.reactionRow}>
              {['❤️', '🔥', '😂', '👍', '😮', '🙏'].map((e) => (
                <Pressable key={e} onPress={() => pickReaction(e)} style={layoutStyles.emojiHit}>
                  <Text style={textStyles.emoji}>{e}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        {/* Stage + side chevrons */}
        <View style={layoutStyles.stageWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous image"
            onPress={goPrev}
            disabled={navDisabled}
            style={({ pressed }) => [
              layoutStyles.chevronSide,
              layoutStyles.chevronLeft,
              navDisabled && layoutStyles.chevronDisabled,
              pressed && !navDisabled && toolbarStyles.iconHitPressed,
            ]}
          >
            <View style={layoutStyles.chevronDisc}>
              <ChevronLeft color={navDisabled ? ICON_DIM : ICON} size={30} strokeWidth={2} />
            </View>
          </Pressable>

          <WebStageView
            style={[layoutStyles.stage, stageWeb]}
            onWheel={onWheel}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={endDrag}
            onMouseLeave={endDrag}
          >
            {loadErr ? (
              <Text style={textStyles.err}>Could not load image</Text>
            ) : (
              <View
                style={[
                  layoutStyles.zoomWrap,
                  { transform: [{ translateX: tx }, { translateY: ty }, { scale }] },
                ]}
              >
                <Image
                  source={{ uri: fullUri }}
                  placeholder={{ uri: thumb }}
                  style={[imageStyles.image, imageSize]}
                  contentFit="contain"
                  transition={200}
                  onError={() => setLoadErr(true)}
                  accessibilityLabel="Full image"
                />
              </View>
            )}
          </WebStageView>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next image"
            onPress={goNext}
            disabled={navDisabled}
            style={({ pressed }) => [
              layoutStyles.chevronSide,
              layoutStyles.chevronRight,
              navDisabled && layoutStyles.chevronDisabled,
              pressed && !navDisabled && toolbarStyles.iconHitPressed,
            ]}
          >
            <View style={layoutStyles.chevronDisc}>
              <ChevronRight color={navDisabled ? ICON_DIM : ICON} size={30} strokeWidth={2} />
            </View>
          </Pressable>
        </View>

        {/* Thumbnail strip */}
        <View style={layoutStyles.thumbStrip}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={layoutStyles.thumbScrollInner}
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
                  style={[layoutStyles.thumbCell, active && layoutStyles.thumbCellActive]}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={active ? 'Current image' : 'Show image'}
                >
                  <Image
                    source={{ uri: tUri }}
                    style={layoutStyles.thumbImg}
                    contentFit="cover"
                    transition={150}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </View>
  );

  return createPortal(tree, document.body);
}

const toolbarStyles = StyleSheet.create({
  iconHit: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHitPressed: {
    opacity: 0.72,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  iconHitDisabled: {
    opacity: 0.4,
  },
  glyph: {
    pointerEvents: 'none',
  },
  zoomRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
  },
});

const layoutStyles = StyleSheet.create({
  root: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 2147483000,
    backgroundColor: BG,
  },
  column: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 12,
    paddingVertical: 12,
    minHeight: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    maxWidth: '38%',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1f1f1f',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolbarScroll: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  toolbarScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingVertical: 4,
    paddingLeft: 8,
    gap: 2,
  },
  reactionPopover: {
    position: 'absolute',
    top: 58,
    right: 16,
    zIndex: 20,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    minWidth: 260,
  },
  reactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  emojiHit: {
    padding: 6,
  },
  stageWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 0,
    position: 'relative',
  },
  stage: {
    flex: 1,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    minWidth: 0,
    minHeight: 0,
    paddingVertical: 8,
  },
  zoomWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronSide: {
    width: 56,
    alignSelf: 'stretch',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  chevronDisc: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronLeft: {
    marginLeft: 6,
  },
  chevronRight: {
    marginRight: 6,
  },
  chevronDisabled: {
    opacity: 0.5,
  },
  thumbStrip: {
    height: 100,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
    justifyContent: 'center',
    paddingVertical: 10,
    backgroundColor: '#080808',
  },
  thumbScrollInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 10,
  },
  thumbCell: {
    width: 64,
    height: 64,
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

const textStyles = StyleSheet.create({
  topTime: {
    marginLeft: 14,
    fontSize: 15,
    fontWeight: '500',
    color: '#a3a3a3',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  err: {
    color: '#fecaca',
    fontSize: 15,
    fontWeight: '600',
  },
  reactionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(248,250,252,0.65)',
    marginBottom: 8,
    textAlign: 'center',
  },
  emoji: {
    fontSize: 26,
  },
});

const imageStyles = StyleSheet.create({
  image: {
    backgroundColor: 'transparent',
  },
});
