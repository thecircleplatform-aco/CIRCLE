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
import { Contrast, Droplets, Highlighter, RotateCw, Scissors, Smile, Type, Undo2, Redo2, Brush, Sun, Sparkles } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Polyline } from 'react-native-svg';
import type { DropImageCropMode } from '../../lib/dropImageEditTypes';
import { DROP_IMAGE_ASPECT_PORTRAIT, DROP_IMAGE_ASPECT_SQUARE } from '../../lib/dropsMediaSpec';
import type { ImageStudioEdits, PaintStroke, PaintTool, ToneAdjustments } from '../../lib/dropImageStudioTypes';
import { DEFAULT_TONE } from '../../lib/dropImageStudioTypes';

export type ImageCanvasEdits = ImageStudioEdits;

type Props = {
  visible: boolean;
  imageUrl: string | null;
  onClose: () => void;
  onSave: (edits: ImageCanvasEdits) => void | Promise<void>;
  /** Quick crop/rotate only. `studio` = Canva-style paint, blur, highlight, tone (export full on web). */
  features?: 'transformsOnly' | 'studio';
};

const COLORS = ['#f43f5e', '#22c55e', '#38bdf8', '#eab308', '#a855f7', '#0f172a', '#ffffff'];
const TONE_STEP = 5;
const TONE_MAX = 40;

function toneCss(tone: ToneAdjustments): string {
  return `brightness(${100 + tone.brightness}%) contrast(${100 + tone.contrast}%) saturate(${100 + tone.saturation}%)`;
}

function polylinePoints(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
}

export default function ImageCanvasEditor({ visible, imageUrl, onClose, onSave, features = 'studio' }: Props) {
  const { theme } = useShellTheme();
  const transformsOnly = features === 'transformsOnly';
  const studio = !transformsOnly;
  const [saveBusy, setSaveBusy] = useState(false);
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
    [rotation, offset.x, offset.y, zoom]
  );

  const webTonePreview = studio && Platform.OS === 'web' && (tone.brightness !== 0 || tone.contrast !== 0 || tone.saturation !== 0);

  const panImage = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'image')
        .onUpdate((e) => setOffset({ x: e.translationX, y: e.translationY })),
    [activeLayer]
  );
  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .enabled(activeLayer === 'image')
        .onUpdate((e) => setZoom(Math.max(1, Math.min(4, e.scale)))),
    [activeLayer]
  );
  const panText = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'text')
        .onUpdate((e) => setTextPos({ x: 24 + e.translationX, y: 24 + e.translationY })),
    [activeLayer]
  );
  const panEmoji = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .enabled(activeLayer === 'emoji')
        .onUpdate((e) => setEmojiPos({ x: 220 + e.translationX, y: 220 + e.translationY })),
    [activeLayer]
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

  const bumpTone = (key: keyof ToneAdjustments, delta: number) => {
    setTone((t) => {
      const next = Math.max(-TONE_MAX, Math.min(TONE_MAX, (t[key] ?? 0) + delta));
      return { ...t, [key]: Math.round(next / TONE_STEP) * TONE_STEP };
    });
  };

  const clearPaint = () => {
    setStrokes([]);
    setRedoStack([]);
    setDraftPoints([]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.title, { color: theme.text }]}>
              {transformsOnly ? 'Crop & rotate' : 'Photo studio'}
            </Text>
            {transformsOnly ? (
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600' }}>
                Drops uses square or 4:5 portrait for feed thumbnails.
              </Text>
            ) : (
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '600' }}>
                Draw, blur, highlight, and tone — full export on web; crop & rotate everywhere.
              </Text>
            )}
          </View>
          <Pressable onPress={onClose}>
            <Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text>
          </Pressable>
        </View>
        <GestureDetector gesture={combinedGesture}>
          <View style={styles.previewWrap} onLayout={onCanvasLayout}>
            <View
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={() => studio && activeLayer === 'draw'}
              onResponderGrant={beginDraw}
              onResponderMove={moveDraw}
              onResponderRelease={endDraw}
            >
              {imageUrl ? (
                <>
                  <Animated.View style={[StyleSheet.absoluteFillObject, previewStyle]}>
                    <View
                      style={[
                        StyleSheet.absoluteFillObject,
                        webTonePreview ? ({ filter: toneCss(tone) } as { filter?: string }) : null,
                      ]}
                    >
                      <Image source={{ uri: imageUrl }} style={styles.preview} resizeMode="cover" />
                    </View>
                  </Animated.View>
                </>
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
                      borderColor: 'rgba(241,245,249,0.95)',
                      left: (canvasLayout.width - cropGuide.w) / 2,
                      top: (canvasLayout.height - cropGuide.h) / 2,
                    },
                  ]}
                />
              ) : null}
              {studio ? (
                <>
                  <Text style={[styles.overlayText, { color: drawColor, left: textPos.x, top: textPos.y }]}>{textOverlay}</Text>
                  <Text style={[styles.overlayEmoji, { left: emojiPos.x, top: emojiPos.y }]}>{emoji}</Text>
                </>
              ) : null}
            </View>
          </View>
        </GestureDetector>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.toolsScroll} keyboardShouldPersistTaps="handled">
          <View style={styles.toolBand}>
            <Text style={[styles.toolGroupLabel, { color: theme.textMuted }]}>Frame</Text>
            <View style={styles.toolRow}>
              <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('free'); setActiveLayer('image'); }}>
                <Scissors size={16} color={theme.text} />
                <Text style={{ color: theme.text }}>Original</Text>
              </Pressable>
              <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('square'); setActiveLayer('image'); }}>
                <Scissors size={16} color={theme.text} />
                <Text style={{ color: theme.text }}>1:1</Text>
              </Pressable>
              <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('portrait'); setActiveLayer('image'); }}>
                <Scissors size={16} color={theme.text} />
                <Text style={{ color: theme.text }}>4:5</Text>
              </Pressable>
              <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => setRotation((r) => (r + 90) % 360)}>
                <RotateCw size={16} color={theme.text} />
                <Text style={{ color: theme.text }}>Rotate</Text>
              </Pressable>
            </View>
          </View>
          {studio ? (
            <>
              <View style={[styles.toolBand, styles.toolBandDivider, { borderLeftColor: theme.border }]}>
                <Text style={[styles.toolGroupLabel, { color: theme.textMuted }]}>Paint</Text>
                <View style={styles.toolRow}>
                <Pressable
                  style={[
                    styles.toolBtn,
                    { borderColor: theme.inputBorder },
                    paintTool === 'pen' && activeLayer === 'draw' ? { borderColor: theme.accent, backgroundColor: theme.surface2 } : null,
                  ]}
                  onPress={() => {
                    setPaintTool('pen');
                    setActiveLayer('draw');
                  }}
                >
                  <Brush size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Pen</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.toolBtn,
                    { borderColor: theme.inputBorder },
                    paintTool === 'highlight' && activeLayer === 'draw' ? { borderColor: theme.accent, backgroundColor: theme.surface2 } : null,
                  ]}
                  onPress={() => {
                    setPaintTool('highlight');
                    setActiveLayer('draw');
                  }}
                >
                  <Highlighter size={16} color={theme.accent} />
                  <Text style={{ color: theme.text }}>Glow</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.toolBtn,
                    { borderColor: theme.inputBorder },
                    paintTool === 'blur' && activeLayer === 'draw' ? { borderColor: theme.accent, backgroundColor: theme.surface2 } : null,
                  ]}
                  onPress={() => {
                    setPaintTool('blur');
                    setActiveLayer('draw');
                  }}
                >
                  <Droplets size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Blur</Text>
                </Pressable>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => setDrawSize((s) => (s >= 12 ? 3 : s + 1))}>
                  <Text style={{ color: theme.text, fontWeight: '800' }}>{drawSize}px</Text>
                </Pressable>
                <Pressable
                  style={[styles.toolBtn, { borderColor: theme.inputBorder }]}
                  onPress={() => {
                    setStrokes((prev) => {
                      if (!prev.length) return prev;
                      const next = [...prev];
                      const popped = next.pop();
                      if (popped) setRedoStack((stack) => [...stack, popped]);
                      return next;
                    });
                  }}
                >
                  <Undo2 size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Undo</Text>
                </Pressable>
                <Pressable
                  style={[styles.toolBtn, { borderColor: theme.inputBorder }]}
                  onPress={() => {
                    setRedoStack((prev) => {
                      if (!prev.length) return prev;
                      const next = [...prev];
                      const stroke = next.pop();
                      if (stroke) setStrokes((s) => [...s, stroke]);
                      return next;
                    });
                  }}
                >
                  <Redo2 size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Redo</Text>
                </Pressable>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={clearPaint}>
                  <Sparkles size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Clear</Text>
                </Pressable>
                </View>
              </View>
              <View style={[styles.toolBand, styles.toolBandDivider, { borderLeftColor: theme.border }]}>
                <Text style={[styles.toolGroupLabel, { color: theme.textMuted }]}>Overlay</Text>
                <View style={styles.toolRow}>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setActiveLayer('text'); setTextOverlay((v) => (v === 'Text' ? 'Your story' : 'Text')); }}>
                  <Type size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Text</Text>
                </Pressable>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setActiveLayer('emoji'); setEmoji((v) => (v === '✨' ? '🔥' : '✨')); }}>
                  <Smile size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>Emoji</Text>
                </Pressable>
                </View>
              </View>
              <View style={[styles.toolBand, styles.toolBandDivider, { borderLeftColor: theme.border }]}>
                <Text style={[styles.toolGroupLabel, { color: theme.textMuted }]}>Tone</Text>
                <View style={styles.toolRow}>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('brightness', -TONE_STEP)}>
                  <Sun size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>−</Text>
                </Pressable>
                <Text style={[styles.toneReadout, { color: theme.text }]}>{tone.brightness}</Text>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('brightness', TONE_STEP)}>
                  <Sun size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>+</Text>
                </Pressable>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('contrast', -TONE_STEP)}>
                  <Contrast size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>−</Text>
                </Pressable>
                <Text style={[styles.toneReadout, { color: theme.text }]}>{tone.contrast}</Text>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('contrast', TONE_STEP)}>
                  <Contrast size={16} color={theme.text} />
                  <Text style={{ color: theme.text }}>+</Text>
                </Pressable>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('saturation', -TONE_STEP)}>
                  <Text style={{ color: theme.text, fontWeight: '800' }}>Sat −</Text>
                </Pressable>
                <Text style={[styles.toneReadout, { color: theme.text }]}>{tone.saturation}</Text>
                <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => bumpTone('saturation', TONE_STEP)}>
                  <Text style={{ color: theme.text, fontWeight: '800' }}>Sat +</Text>
                </Pressable>
                </View>
              </View>
            </>
          ) : null}
        </ScrollView>

        {studio ? (
          <View style={styles.colors}>
            {COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setDrawColor(c)}
                style={[styles.swatch, { backgroundColor: c, borderColor: drawColor === c ? theme.text : 'transparent' }]}
              />
            ))}
          </View>
        ) : null}

        {studio && Platform.OS !== 'web' ? (
          <Text style={[styles.exportNote, { color: theme.textMuted }]}>
            Paint & tone export in full quality on web. This device applies crop & rotation only when you Apply.
          </Text>
        ) : null}

        <Pressable
          disabled={saveBusy}
          style={[styles.saveBtn, { backgroundColor: theme.accent }, saveBusy && { opacity: 0.72 }]}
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
            <ActivityIndicator color={theme.accentFg} />
          ) : (
            <Text style={[styles.saveText, { color: theme.accentFg }]}>{transformsOnly ? 'Apply' : 'Save'}</Text>
          )}
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
  },
  title: { fontSize: 16, fontWeight: '900' },
  previewWrap: {
    height: 320,
    margin: 14,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { width: '100%', height: '100%' },
  overlayText: { position: 'absolute', fontSize: 24, fontWeight: '900' },
  overlayEmoji: { position: 'absolute', fontSize: 34 },
  cropGuide: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: 8,
  },
  toolsScroll: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: 10,
    paddingBottom: 4,
    gap: 8,
    flexGrow: 0,
  },
  toolBand: { marginRight: 4, justifyContent: 'center', gap: 4, paddingVertical: 2 },
  toolBandDivider: { paddingLeft: 12, borderLeftWidth: StyleSheet.hairlineWidth },
  toolRow: { flexDirection: 'row', flexWrap: 'nowrap', gap: 6, alignItems: 'center' },
  toolGroupLabel: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  toolBtn: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toneReadout: { minWidth: 22, fontSize: 12, fontWeight: '900', textAlign: 'center' },
  colors: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 8 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  exportNote: {
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 16,
    textAlign: 'center',
    lineHeight: 16,
  },
  saveBtn: { margin: 14, borderRadius: 999, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontWeight: '900' },
});
