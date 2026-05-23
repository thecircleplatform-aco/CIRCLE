import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type GestureResponderEvent,
} from 'react-native';
import {
  Brush,
  Droplets,
  Highlighter,
  Minus,
  Plus,
  RotateCw,
  Scissors,
  Smile,
  Sparkles,
  Type,
  Undo2,
  Redo2,
  X,
  Check,
} from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Polyline } from 'react-native-svg';
import type { DropImageCropMode } from '../../lib/dropImageEditTypes';
import { DROP_IMAGE_ASPECT_PORTRAIT, DROP_IMAGE_ASPECT_SQUARE } from '../../lib/dropsMediaSpec';
import type { ImageStudioEdits, PaintStroke, PaintTool, ToneAdjustments } from '../../lib/dropImageStudioTypes';
import { DEFAULT_TONE, toneAdjustmentsFilter } from '../../lib/dropImageStudioTypes';
import StudioColorAdjustPanel from './StudioColorAdjustPanel';

export type ImageCanvasEdits = ImageStudioEdits;

type Props = {
  visible: boolean;
  imageUrl: string | null;
  onClose: () => void;
  onSave: (edits: ImageCanvasEdits) => void | Promise<void>;
  features?: 'transformsOnly' | 'studio';
};

type EditorTab = 'frame' | 'brush' | 'adjust' | 'overlay';

const COLORS = ['#f43f5e', '#22c55e', '#38bdf8', '#eab308', '#a855f7', '#0f172a', '#ffffff'];
function polylinePoints(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
}

function EditorIconBtn({
  active,
  onPress,
  label,
  children,
  accent,
  border,
  bg,
  bgActive,
  text,
}: {
  active?: boolean;
  onPress: () => void;
  label: string;
  children: React.ReactNode;
  accent: string;
  border: string;
  bg: string;
  bgActive: string;
  text: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        {
          backgroundColor: active ? bgActive : bg,
          borderColor: active ? accent : border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {children}
      <Text style={[styles.iconBtnLabel, { color: active ? accent : text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function ImageCanvasEditor({ visible, imageUrl, onClose, onSave, features = 'studio' }: Props) {
  const { theme } = useShellTheme();
  const transformsOnly = features === 'transformsOnly';
  const studio = !transformsOnly;

  const editor = useMemo(() => {
    const isDark = theme.mode === 'dark';
    return {
      bg: isDark ? '#000000' : '#f5f5f7',
      panel: isDark ? '#111111' : '#ffffff',
      panelBorder: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
      text: isDark ? '#ffffff' : '#0a0a0a',
      textMuted: isDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.45)',
      accent: isDark ? '#ffffff' : '#0a0a0a',
      accentFg: isDark ? '#0a0a0a' : '#ffffff',
      chip: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
      chipActive: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)',
      canvas: '#000000',
      graphBg: isDark ? '#0a0a0a' : '#ebebeb',
      grid: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
    };
  }, [theme.mode]);

  const [saveBusy, setSaveBusy] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('frame');
  const [crop, setCrop] = useState<DropImageCropMode>('free');
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [drawColor, setDrawColor] = useState(COLORS[0]);
  const [drawSize, setDrawSize] = useState(4);
  const [paintTool, setPaintTool] = useState<PaintTool>('pen');
  const [strokes, setStrokes] = useState<PaintStroke[]>([]);
  const [redoStack, setRedoStack] = useState<PaintStroke[]>([]);
  const [draftPoints, setDraftPoints] = useState<{ x: number; y: number }[]>([]);
  const [textOverlay, setTextOverlay] = useState('Text');
  const [textPos, setTextPos] = useState({ x: 24, y: 24 });
  const [emoji, setEmoji] = useState('✨');
  const [emojiPos, setEmojiPos] = useState({ x: 220, y: 220 });
  const [canvasLayout, setCanvasLayout] = useState({ width: 0, height: 0 });
  const [tone, setTone] = useState<ToneAdjustments>({ ...DEFAULT_TONE });
  const [activeLayer, setActiveLayer] = useState<'image' | 'draw' | 'text' | 'emoji'>('image');

  useEffect(() => {
    if (!visible) setSaveBusy(false);
  }, [visible]);

  const previewStyle = useMemo(
    () => ({ transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }, { rotate: `${rotation}deg` }] }),
    [rotation, offset.x, offset.y, zoom],
  );

  const webTonePreview =
    studio &&
    Platform.OS === 'web' &&
    (tone.brightness !== 0 ||
      tone.contrast !== 0 ||
      tone.saturation !== 0 ||
      (tone.warmth ?? 0) !== 0 ||
      (tone.hue ?? 0) !== 0);

  const panImage = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'image')
        .onUpdate((e) => setOffset({ x: e.translationX, y: e.translationY })),
    [activeLayer],
  );
  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .enabled(activeLayer === 'image')
        .onUpdate((e) => setZoom(Math.max(1, Math.min(4, e.scale)))),
    [activeLayer],
  );
  const panText = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'text')
        .onUpdate((e) => setTextPos({ x: 24 + e.translationX, y: 24 + e.translationY })),
    [activeLayer],
  );
  const panEmoji = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'emoji')
        .onUpdate((e) => setEmojiPos({ x: 220 + e.translationX, y: 220 + e.translationY })),
    [activeLayer],
  );
  const combinedGesture = Gesture.Simultaneous(panImage, pinch, panText, panEmoji);

  const onCanvasLayout = (e: LayoutChangeEvent) => {
    setCanvasLayout({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height });
  };

  const cropGuide = useMemo(() => {
    if (crop === 'free') return null;
    const { width, height } = canvasLayout;
    if (!width || !height) return null;
    const ratio = crop === 'square' ? DROP_IMAGE_ASPECT_SQUARE : DROP_IMAGE_ASPECT_PORTRAIT;
    let w = width * 0.86;
    let h = w / ratio;
    if (h > height * 0.86) {
      h = height * 0.86;
      w = h * ratio;
    }
    return { w, h };
  }, [canvasLayout, crop]);

  const beginDraw = (e: GestureResponderEvent) => {
    if (transformsOnly || activeLayer !== 'draw') return;
    const { locationX: x, locationY: y } = e.nativeEvent;
    setDraftPoints([{ x, y }]);
  };

  const moveDraw = (e: GestureResponderEvent) => {
    if (transformsOnly || activeLayer !== 'draw' || draftPoints.length === 0) return;
    const { locationX: x, locationY: y } = e.nativeEvent;
    setDraftPoints((prev) => {
      const last = prev[prev.length - 1];
      if (!last) return [{ x, y }];
      const dx = x - last.x;
      const dy = y - last.y;
      if (dx * dx + dy * dy < 2.5) return prev;
      return [...prev, { x, y }];
    });
  };

  const endDraw = () => {
    if (transformsOnly || draftPoints.length < 2) {
      setDraftPoints([]);
      return;
    }
    const stroke: PaintStroke = {
      points: [...draftPoints],
      color: drawColor,
      size: drawSize,
      tool: paintTool,
    };
    setStrokes((prev) => [...prev, stroke]);
    setRedoStack([]);
    setDraftPoints([]);
  };

  const clearPaint = () => {
    setStrokes([]);
    setRedoStack([]);
    setDraftPoints([]);
  };

  const selectPaintTool = (tool: PaintTool) => {
    setPaintTool(tool);
    setActiveLayer('draw');
    setEditorTab('brush');
  };

  const tabs: { id: EditorTab; label: string }[] = studio
    ? [
        { id: 'frame', label: 'Frame' },
        { id: 'brush', label: 'Brush' },
        { id: 'adjust', label: 'Adjust' },
        { id: 'overlay', label: 'Overlay' },
      ]
    : [{ id: 'frame', label: 'Frame' }];

  const renderPanel = () => {
    if (editorTab === 'frame') {
      return (
        <View style={styles.panelSection}>
          <Text style={[styles.panelHint, { color: editor.textMuted }]}>
            {transformsOnly ? 'Crop for Drops feed (square or 4:5)' : 'Crop ratio and rotation'}
          </Text>
          <View style={styles.iconRow}>
            <EditorIconBtn
              label="Free"
              active={crop === 'free'}
              onPress={() => {
                setCrop('free');
                setActiveLayer('image');
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Scissors size={18} color={crop === 'free' ? editor.accent : editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="1:1"
              active={crop === 'square'}
              onPress={() => {
                setCrop('square');
                setActiveLayer('image');
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <View style={[styles.ratioBox, { borderColor: editor.text }]} />
            </EditorIconBtn>
            <EditorIconBtn
              label="4:5"
              active={crop === 'portrait'}
              onPress={() => {
                setCrop('portrait');
                setActiveLayer('image');
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <View style={[styles.ratioPortrait, { borderColor: editor.text }]} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Rotate"
              onPress={() => setRotation((r) => (r + 90) % 360)}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <RotateCw size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
          </View>
        </View>
      );
    }

    if (editorTab === 'brush') {
      return (
        <View style={styles.panelSection}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brushScroll}>
          <View style={styles.iconRow}>
            <EditorIconBtn
              label="Pen"
              active={paintTool === 'pen' && activeLayer === 'draw'}
              onPress={() => selectPaintTool('pen')}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Brush size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Glow"
              active={paintTool === 'highlight' && activeLayer === 'draw'}
              onPress={() => selectPaintTool('highlight')}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Highlighter size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Blur"
              active={paintTool === 'blur' && activeLayer === 'draw'}
              onPress={() => selectPaintTool('blur')}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Droplets size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Undo"
              onPress={() => {
                setStrokes((prev) => {
                  if (!prev.length) return prev;
                  const next = [...prev];
                  const popped = next.pop();
                  if (popped) setRedoStack((stack) => [...stack, popped]);
                  return next;
                });
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Undo2 size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Redo"
              onPress={() => {
                setRedoStack((prev) => {
                  if (!prev.length) return prev;
                  const next = [...prev];
                  const stroke = next.pop();
                  if (stroke) setStrokes((s) => [...s, stroke]);
                  return next;
                });
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Redo2 size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Clear"
              onPress={clearPaint}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Sparkles size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
          </View>
          </ScrollView>

          <View style={styles.sizeRow}>
            <Text style={[styles.sizeLabel, { color: editor.textMuted }]}>Size</Text>
            <Pressable
              onPress={() => setDrawSize((s) => Math.max(2, s - 1))}
              style={[styles.sizeStep, { borderColor: editor.panelBorder, backgroundColor: editor.chip }]}
            >
              <Minus size={16} color={editor.text} />
            </Pressable>
            <Text style={[styles.sizeValue, { color: editor.text }]}>{drawSize}px</Text>
            <Pressable
              onPress={() => setDrawSize((s) => Math.min(16, s + 1))}
              style={[styles.sizeStep, { borderColor: editor.panelBorder, backgroundColor: editor.chip }]}
            >
              <Plus size={16} color={editor.text} />
            </Pressable>
          </View>

          <View style={styles.colorRow}>
            {COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => {
                  setDrawColor(c);
                  setActiveLayer('draw');
                }}
                style={[
                  styles.swatch,
                  { backgroundColor: c },
                  drawColor === c && { borderColor: editor.accent, borderWidth: 2.5 },
                  drawColor !== c && { borderColor: editor.panelBorder, borderWidth: 1 },
                ]}
              />
            ))}
          </View>
        </View>
      );
    }

    if (editorTab === 'adjust') {
      return (
        <View style={styles.panelSection}>
          <StudioColorAdjustPanel
            tone={tone}
            onChange={setTone}
            editor={{
              text: editor.text,
              textMuted: editor.textMuted,
              accent: editor.accent,
              panelBorder: editor.panelBorder,
              chip: editor.chip,
              chipActive: editor.chipActive,
              graphBg: editor.graphBg,
              grid: editor.grid,
            }}
          />
        </View>
      );
    }

    if (editorTab === 'overlay') {
      return (
        <View style={styles.panelSection}>
          <Text style={[styles.panelHint, { color: editor.textMuted }]}>Drag text or emoji on the canvas</Text>
          <View style={styles.iconRow}>
            <EditorIconBtn
              label="Text"
              active={activeLayer === 'text'}
              onPress={() => {
                setActiveLayer('text');
                setTextOverlay((v) => (v === 'Text' ? 'Your story' : 'Text'));
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Type size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
            <EditorIconBtn
              label="Emoji"
              active={activeLayer === 'emoji'}
              onPress={() => {
                setActiveLayer('emoji');
                setEmoji((v) => (v === '✨' ? '🔥' : '✨'));
              }}
              accent={editor.accent}
              border={editor.panelBorder}
              bg={editor.chip}
              bgActive={editor.chipActive}
              text={editor.text}
            >
              <Smile size={18} color={editor.text} strokeWidth={2} />
            </EditorIconBtn>
          </View>
        </View>
      );
    }

    return null;
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: editor.bg }]}>
        <View style={[styles.header, { borderBottomColor: editor.panelBorder }]}>
          <Pressable onPress={onClose} hitSlop={12} style={styles.headerSide}>
            <X size={22} color={editor.text} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={[styles.title, { color: editor.text }]}>
              {transformsOnly ? 'Crop & rotate' : 'Studio'}
            </Text>
          </View>
          <Pressable
            disabled={saveBusy}
            onPress={() => {
              if (saveBusy) return;
              const fw = canvasLayout.width || 1;
              const fh = canvasLayout.height || 1;
              const payload: ImageStudioEdits = {
                crop,
                rotation,
                zoom,
                offsetX: offset.x,
                offsetY: offset.y,
                strokes,
                textOverlay,
                textX: textPos.x,
                textY: textPos.y,
                emoji,
                emojiX: emojiPos.x,
                emojiY: emojiPos.y,
                tone: { ...tone },
                frameWidth: fw,
                frameHeight: fh,
                textColor: drawColor,
              };
              void (async () => {
                setSaveBusy(true);
                try {
                  await Promise.resolve(onSave(payload));
                } finally {
                  setSaveBusy(false);
                }
              })();
            }}
            hitSlop={12}
            style={styles.headerSide}
          >
            {saveBusy ? (
              <ActivityIndicator size="small" color={editor.text} />
            ) : (
              <Check size={22} color={editor.text} strokeWidth={2.4} />
            )}
          </Pressable>
        </View>

        <GestureDetector gesture={combinedGesture}>
          <View style={[styles.previewWrap, { backgroundColor: editor.canvas }]} onLayout={onCanvasLayout}>
            <View
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={() => studio && activeLayer === 'draw'}
              onResponderGrant={beginDraw}
              onResponderMove={moveDraw}
              onResponderRelease={endDraw}
            >
              {imageUrl ? (
                <Animated.View style={[StyleSheet.absoluteFillObject, previewStyle]}>
                  <View
                    style={[
                      StyleSheet.absoluteFillObject,
                        webTonePreview ? ({ filter: toneAdjustmentsFilter(tone) } as { filter?: string }) : null,
                    ]}
                  >
                    <Image source={{ uri: imageUrl }} style={styles.preview} resizeMode="cover" />
                  </View>
                </Animated.View>
              ) : null}
              {studio ? (
                <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
                  {strokes.map((stroke, idx) => {
                    const pts = polylinePoints(stroke.points);
                    if (stroke.tool === 'pen') {
                      return (
                        <Polyline
                          key={`s-${idx}`}
                          points={pts}
                          fill="none"
                          stroke={stroke.color}
                          strokeWidth={stroke.size}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      );
                    }
                    if (stroke.tool === 'highlight') {
                      return (
                        <Polyline
                          key={`s-${idx}`}
                          points={pts}
                          fill="none"
                          stroke="rgba(252,211,77,0.45)"
                          strokeWidth={Math.max(8, stroke.size * 3.5)}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      );
                    }
                    return (
                      <Polyline
                        key={`s-${idx}`}
                        points={pts}
                        fill="none"
                        stroke="rgba(255,255,255,0.22)"
                        strokeWidth={Math.max(10, stroke.size * 5)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  })}
                  {draftPoints.length >= 2 ? (
                    <Polyline
                      points={polylinePoints(draftPoints)}
                      fill="none"
                      stroke={
                        paintTool === 'pen'
                          ? drawColor
                          : paintTool === 'highlight'
                            ? 'rgba(252,211,77,0.45)'
                            : 'rgba(255,255,255,0.22)'
                      }
                      strokeWidth={
                        paintTool === 'pen'
                          ? drawSize
                          : paintTool === 'highlight'
                            ? Math.max(8, drawSize * 3.5)
                            : Math.max(10, drawSize * 5)
                      }
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ) : null}
                </Svg>
              ) : null}
              {cropGuide ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.cropGuide,
                    {
                      width: cropGuide.w,
                      height: cropGuide.h,
                      left: (canvasLayout.width - cropGuide.w) / 2,
                      top: (canvasLayout.height - cropGuide.h) / 2,
                    },
                  ]}
                />
              ) : null}
              {studio ? (
                <>
                  <Text style={[styles.overlayText, { color: drawColor, left: textPos.x, top: textPos.y }]}>
                    {textOverlay}
                  </Text>
                  <Text style={[styles.overlayEmoji, { left: emojiPos.x, top: emojiPos.y }]}>{emoji}</Text>
                </>
              ) : null}
            </View>
          </View>
        </GestureDetector>

        <View style={[styles.bottomPanel, { backgroundColor: editor.panel, borderTopColor: editor.panelBorder }]}>
          <View style={styles.tabBar}>
            {tabs.map((tab) => {
              const active = editorTab === tab.id;
              return (
                <Pressable
                  key={tab.id}
                  onPress={() => setEditorTab(tab.id)}
                  style={[
                    styles.tab,
                    active && { borderBottomColor: editor.accent, borderBottomWidth: 2 },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      { color: active ? editor.text : editor.textMuted },
                      active && styles.tabLabelActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={[styles.panelScroll, editorTab === 'adjust' && styles.panelScrollTall]}
            contentContainerStyle={styles.panelScrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {renderPanel()}
          </ScrollView>

          {studio && Platform.OS !== 'web' ? (
            <Text style={[styles.exportNote, { color: editor.textMuted }]}>
              Full paint export on web · crop & rotate apply on this device
            </Text>
          ) : null}

          <Pressable
            disabled={saveBusy}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: editor.accent, opacity: saveBusy ? 0.6 : pressed ? 0.9 : 1 },
            ]}
            onPress={() => {
              if (saveBusy) return;
              const fw = canvasLayout.width || 1;
              const fh = canvasLayout.height || 1;
              const payload: ImageStudioEdits = {
                crop,
                rotation,
                zoom,
                offsetX: offset.x,
                offsetY: offset.y,
                strokes,
                textOverlay,
                textX: textPos.x,
                textY: textPos.y,
                emoji,
                emojiX: emojiPos.x,
                emojiY: emojiPos.y,
                tone: { ...tone },
                frameWidth: fw,
                frameHeight: fh,
                textColor: drawColor,
              };
              void (async () => {
                setSaveBusy(true);
                try {
                  await Promise.resolve(onSave(payload));
                } finally {
                  setSaveBusy(false);
                }
              })();
            }}
          >
            {saveBusy ? (
              <ActivityIndicator color={editor.accentFg} />
            ) : (
              <Text style={[styles.primaryBtnText, { color: editor.accentFg }]}>
                {transformsOnly ? 'Apply' : 'Done'}
              </Text>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  previewWrap: {
    flex: 1,
    marginHorizontal: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { width: '100%', height: '100%' },
  overlayText: { position: 'absolute', fontSize: 24, fontWeight: '800' },
  overlayEmoji: { position: 'absolute', fontSize: 34 },
  cropGuide: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.9)',
    borderRadius: 4,
  },
  bottomPanel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: Platform.OS === 'ios' ? 24 : 16,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.15)',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabLabel: { fontSize: 13, fontWeight: '600' },
  tabLabelActive: { fontWeight: '700' },
  panelScroll: { maxHeight: 168 },
  panelScrollTall: { maxHeight: 340 },
  brushScroll: { paddingRight: 8 },
  panelScrollContent: { paddingBottom: 4 },
  panelSection: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8, gap: 12 },
  panelHint: { fontSize: 12, fontWeight: '500' },
  iconRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 8,
    justifyContent: 'flex-start',
  },
  iconBtn: {
    width: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  iconBtnLabel: { fontSize: 10, fontWeight: '600' },
  ratioBox: {
    width: 16,
    height: 16,
    borderWidth: 1.5,
    borderRadius: 2,
  },
  ratioPortrait: {
    width: 12,
    height: 16,
    borderWidth: 1.5,
    borderRadius: 2,
  },
  sizeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sizeLabel: { fontSize: 12, fontWeight: '600', width: 36 },
  sizeStep: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeValue: { fontSize: 14, fontWeight: '700', minWidth: 40, textAlign: 'center' },
  colorRow: {
    flexDirection: 'row',
    gap: 10,
    flexWrap: 'wrap',
  },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  exportNote: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 20,
    paddingTop: 4,
    lineHeight: 15,
  },
  primaryBtn: {
    marginHorizontal: 16,
    marginTop: 10,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 16, fontWeight: '700' },
});
