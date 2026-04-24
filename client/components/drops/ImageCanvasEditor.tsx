import React, { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type GestureResponderEvent } from 'react-native';
import { RotateCw, Scissors, Smile, Type, Undo2, Redo2, Brush } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';

export type ImageCanvasEdits = {
  crop: 'free' | 'square' | 'portrait';
  rotation: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  drawColor: string;
  drawSize: number;
  strokes: Array<{ d: string; color: string; size: number }>;
  textOverlay: string;
  textX: number;
  textY: number;
  emoji: string;
  emojiX: number;
  emojiY: number;
};

type Props = {
  visible: boolean;
  imageUrl: string | null;
  onClose: () => void;
  onSave: (edits: ImageCanvasEdits) => void;
};

const COLORS = ['#f43f5e', '#22c55e', '#38bdf8', '#eab308'];

export default function ImageCanvasEditor({ visible, imageUrl, onClose, onSave }: Props) {
  const { theme } = useShellTheme();
  const [crop, setCrop] = useState<ImageCanvasEdits['crop']>('free');
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [drawColor, setDrawColor] = useState(COLORS[0]);
  const [drawSize, setDrawSize] = useState(4);
  const [strokes, setStrokes] = useState<Array<{ d: string; color: string; size: number }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ d: string; color: string; size: number }>>([]);
  const [draftPath, setDraftPath] = useState('');
  const [textOverlay, setTextOverlay] = useState('Text');
  const [textPos, setTextPos] = useState({ x: 24, y: 24 });
  const [emoji, setEmoji] = useState('✨');
  const [emojiPos, setEmojiPos] = useState({ x: 220, y: 220 });
  const [canvasLayout, setCanvasLayout] = useState({ width: 0, height: 0 });
  const [activeLayer, setActiveLayer] = useState<'image' | 'draw' | 'text' | 'emoji'>('image');

  const previewStyle = useMemo(
    () => ({ transform: [{ translateX: offset.x }, { translateY: offset.y }, { scale: zoom }, { rotate: `${rotation}deg` }] }),
    [rotation, offset.x, offset.y, zoom]
  );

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
    const ratio = crop === 'square' ? 1 : 4 / 5;
    let w = width * 0.86;
    let h = w / ratio;
    if (h > height * 0.86) {
      h = height * 0.86;
      w = h * ratio;
    }
    return { w, h };
  }, [canvasLayout, crop]);

  const beginDraw = (e: GestureResponderEvent) => {
    if (activeLayer !== 'draw') return;
    const { locationX, locationY } = e.nativeEvent;
    setDraftPath(`M ${locationX} ${locationY}`);
  };
  const moveDraw = (e: GestureResponderEvent) => {
    if (activeLayer !== 'draw' || !draftPath) return;
    const { locationX, locationY } = e.nativeEvent;
    setDraftPath((prev) => `${prev} L ${locationX} ${locationY}`);
  };
  const endDraw = () => {
    if (!draftPath) return;
    setStrokes((prev) => [...prev, { d: draftPath, color: drawColor, size: drawSize }]);
    setRedoStack([]);
    setDraftPath('');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Text style={[styles.title, { color: theme.text }]}>Image Canvas</Text>
          <Pressable onPress={onClose}><Text style={{ color: theme.textMuted, fontWeight: '700' }}>Cancel</Text></Pressable>
        </View>
        <GestureDetector gesture={combinedGesture}>
          <View style={styles.previewWrap} onLayout={onCanvasLayout}>
            <View style={StyleSheet.absoluteFill} onStartShouldSetResponder={() => activeLayer === 'draw'} onResponderGrant={beginDraw} onResponderMove={moveDraw} onResponderRelease={endDraw}>
              {imageUrl ? <Image source={{ uri: imageUrl }} style={[styles.preview, previewStyle]} /> : null}
              <Svg style={StyleSheet.absoluteFill}>
                {strokes.map((stroke, idx) => (
                  <Path key={`${stroke.d}-${idx}`} d={stroke.d} stroke={stroke.color} strokeWidth={stroke.size} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                ))}
                {draftPath ? <Path d={draftPath} stroke={drawColor} strokeWidth={drawSize} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
              </Svg>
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
              <Text style={[styles.overlayText, { color: drawColor, left: textPos.x, top: textPos.y }]}>{textOverlay}</Text>
              <Text style={[styles.overlayEmoji, { left: emojiPos.x, top: emojiPos.y }]}>{emoji}</Text>
            </View>
          </View>
        </GestureDetector>
        <View style={styles.tools}>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('free'); setActiveLayer('image'); }}><Scissors size={16} color={theme.text} /><Text style={{ color: theme.text }}>Free</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('square'); setActiveLayer('image'); }}><Scissors size={16} color={theme.text} /><Text style={{ color: theme.text }}>Square</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setCrop('portrait'); setActiveLayer('image'); }}><Scissors size={16} color={theme.text} /><Text style={{ color: theme.text }}>Portrait</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => setRotation((r) => (r + 90) % 360)}><RotateCw size={16} color={theme.text} /><Text style={{ color: theme.text }}>Rotate</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setActiveLayer('draw'); setDrawSize((s) => (s >= 10 ? 3 : s + 1)); }}><Brush size={16} color={theme.text} /><Text style={{ color: theme.text }}>Draw {drawSize}</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setActiveLayer('text'); setTextOverlay((v) => (v === 'Text' ? 'Circle' : 'Text')); }}><Type size={16} color={theme.text} /><Text style={{ color: theme.text }}>Text</Text></Pressable>
          <Pressable style={[styles.toolBtn, { borderColor: theme.inputBorder }]} onPress={() => { setActiveLayer('emoji'); setEmoji((v) => (v === '✨' ? '🔥' : '✨')); }}><Smile size={16} color={theme.text} /><Text style={{ color: theme.text }}>Emoji</Text></Pressable>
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
          ><Undo2 size={16} color={theme.text} /><Text style={{ color: theme.text }}>Undo</Text></Pressable>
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
          ><Redo2 size={16} color={theme.text} /><Text style={{ color: theme.text }}>Redo</Text></Pressable>
        </View>
        <View style={styles.colors}>
          {COLORS.map((c) => (
            <Pressable key={c} onPress={() => setDrawColor(c)} style={[styles.swatch, { backgroundColor: c, borderColor: drawColor === c ? theme.text : 'transparent' }]} />
          ))}
        </View>
        <Pressable
          style={[styles.saveBtn, { backgroundColor: theme.accent }]}
          onPress={() => onSave({
            crop,
            rotation,
            zoom,
            offsetX: offset.x,
            offsetY: offset.y,
            drawColor,
            drawSize,
            strokes,
            textOverlay,
            textX: textPos.x,
            textY: textPos.y,
            emoji,
            emojiX: emojiPos.x,
            emojiY: emojiPos.y,
          })}
        >
          <Text style={[styles.saveText, { color: theme.accentFg }]}>Save Edit</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'space-between', flexDirection: 'row' },
  title: { fontSize: 16, fontWeight: '900' },
  previewWrap: { height: 320, margin: 14, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center' },
  preview: { width: '100%', height: '100%' },
  overlayText: { position: 'absolute', fontSize: 24, fontWeight: '900' },
  overlayEmoji: { position: 'absolute', fontSize: 34 },
  cropGuide: {
    position: 'absolute',
    borderWidth: 2,
    borderRadius: 8,
  },
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14 },
  toolBtn: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 6 },
  colors: { flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingTop: 12 },
  swatch: { width: 26, height: 26, borderRadius: 13, borderWidth: 2 },
  saveBtn: { margin: 14, borderRadius: 999, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  saveText: { fontWeight: '900' },
});
