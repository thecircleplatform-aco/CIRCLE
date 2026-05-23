import { X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { clamp, runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  exportSquareCroppedBlob,
  SQUARE_CROP_PREVIEW_BOX,
  SQUARE_CROP_ZOOM_MAX,
  SQUARE_CROP_ZOOM_MIN,
} from '../../lib/webSquareImageCrop';

type Palette = {
  bg: string;
  panel: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
};

type Props = {
  visible: boolean;
  imageUri: string | null;
  imageWidth: number;
  imageHeight: number;
  title?: string;
  applyLabel?: string;
  palette?: Partial<Palette>;
  onClose: () => void;
  onApply: (blob: Blob) => void | Promise<void>;
};

const DEFAULT_PALETTE: Palette = {
  bg: '#ffffff',
  panel: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: 'rgba(15,23,42,0.1)',
  accent: '#2563eb',
};

export function WebSquareImageCropModal({
  visible,
  imageUri,
  imageWidth,
  imageHeight,
  title = 'Crop photo',
  applyLabel = 'Apply crop',
  palette: paletteIn,
  onClose,
  onApply,
}: Props) {
  const palette = { ...DEFAULT_PALETTE, ...paletteIn };
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const [zoomLabel, setZoomLabel] = useState(1.2);
  const [applying, setApplying] = useState(false);

  const iwSv = useSharedValue(0);
  const ihSv = useSharedValue(0);
  const zoomSv = useSharedValue(1.2);
  const focusXSv = useSharedValue(0.5);
  const focusYSv = useSharedValue(0.5);
  const pinchZoomStart = useSharedValue(1.2);
  const panFocusX0 = useSharedValue(0.5);
  const panFocusY0 = useSharedValue(0.5);

  useEffect(() => {
    iwSv.value = imageWidth;
    ihSv.value = imageHeight;
  }, [imageWidth, imageHeight, iwSv, ihSv]);

  useEffect(() => {
    if (!visible || !imageUri || imageWidth <= 0 || imageHeight <= 0) return;
    zoomSv.value = 1.2;
    focusXSv.value = 0.5;
    focusYSv.value = 0.5;
    setZoomLabel(1.2);
  }, [visible, imageUri, imageWidth, imageHeight, zoomSv, focusXSv, focusYSv]);

  const syncZoomLabel = useCallback((z: number) => {
    setZoomLabel(Math.round(z * 10) / 10);
  }, []);

  const bumpZoom = useCallback(
    (delta: number) => {
      const next = Math.min(SQUARE_CROP_ZOOM_MAX, Math.max(SQUARE_CROP_ZOOM_MIN, zoomSv.value + delta));
      zoomSv.value = next;
      syncZoomLabel(next);
    },
    [zoomSv, syncZoomLabel]
  );

  const bumpFocus = useCallback(
    (axis: 'x' | 'y', delta: number) => {
      if (axis === 'x') {
        focusXSv.value = clamp(focusXSv.value + delta, 0, 1);
      } else {
        focusYSv.value = clamp(focusYSv.value + delta, 0, 1);
      }
    },
    [focusXSv, focusYSv]
  );

  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onBegin(() => {
          pinchZoomStart.value = zoomSv.value;
        })
        .onUpdate((e) => {
          const next = clamp(pinchZoomStart.value * e.scale, SQUARE_CROP_ZOOM_MIN, SQUARE_CROP_ZOOM_MAX);
          zoomSv.value = next;
          runOnJS(syncZoomLabel)(next);
        }),
    [pinchZoomStart, zoomSv, syncZoomLabel]
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .onBegin(() => {
          panFocusX0.value = focusXSv.value;
          panFocusY0.value = focusYSv.value;
        })
        .onUpdate((e) => {
          const iw = iwSv.value;
          const ih = ihSv.value;
          if (iw <= 0 || ih <= 0) return;
          const short = Math.min(iw, ih);
          const z = clamp(zoomSv.value, SQUARE_CROP_ZOOM_MIN, SQUARE_CROP_ZOOM_MAX);
          const side = Math.max(64, Math.min(short, short / z));
          const scale = SQUARE_CROP_PREVIEW_BOX / side;
          const maxOx = Math.max(0, iw - side);
          const maxOy = Math.max(0, ih - side);
          const ox0 = maxOx * panFocusX0.value;
          const oy0 = maxOy * panFocusY0.value;
          const ox = clamp(ox0 - e.translationX / scale, 0, maxOx);
          const oy = clamp(oy0 - e.translationY / scale, 0, maxOy);
          focusXSv.value = maxOx > 0 ? ox / maxOx : 0.5;
          focusYSv.value = maxOy > 0 ? oy / maxOy : 0.5;
        }),
    [iwSv, ihSv, zoomSv, focusXSv, focusYSv, panFocusX0, panFocusY0]
  );

  const canvasGesture = useMemo(
    () => Gesture.Simultaneous(pinchGesture, panGesture),
    [pinchGesture, panGesture]
  );

  const cropImageStyle = useAnimatedStyle(() => {
    'worklet';
    const iw = iwSv.value;
    const ih = ihSv.value;
    if (iw <= 0 || ih <= 0) {
      return { width: 0, height: 0, left: 0, top: 0, position: 'absolute' as const };
    }
    const short = Math.min(iw, ih);
    const z = Math.min(SQUARE_CROP_ZOOM_MAX, Math.max(SQUARE_CROP_ZOOM_MIN, zoomSv.value));
    const side = Math.max(64, Math.min(short, short / z));
    const maxOx = Math.max(0, iw - side);
    const maxOy = Math.max(0, ih - side);
    const originX = maxOx * focusXSv.value;
    const originY = maxOy * focusYSv.value;
    const scale = SQUARE_CROP_PREVIEW_BOX / side;
    return {
      position: 'absolute' as const,
      width: iw * scale,
      height: ih * scale,
      left: -originX * scale,
      top: -originY * scale,
    };
  });

  const onApplyPress = useCallback(async () => {
    if (!imageUri || imageWidth <= 0 || imageHeight <= 0) return;
    if (Platform.OS !== 'web') {
      Alert.alert('Web only', 'Image crop export runs in the browser admin.');
      return;
    }
    setApplying(true);
    const zoom = zoomSv.value;
    const focusX = focusXSv.value;
    const focusY = focusYSv.value;
    try {
      const blob = await exportSquareCroppedBlob(imageUri, imageWidth, imageHeight, zoom, focusX, focusY, 512);
      await onApply(blob);
    } catch (e) {
      Alert.alert('Crop failed', e instanceof Error ? e.message : String(e));
    } finally {
      setApplying(false);
    }
  }, [imageUri, imageWidth, imageHeight, zoomSv, focusXSv, focusYSv, onApply]);

  const maxBodyW = Math.min(winW - 24, 480);

  if (!visible || !imageUri) return null;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: palette.bg, paddingTop: insets.top + 8 }]}>
        <View style={[styles.topBar, { borderBottomColor: palette.border, maxWidth: maxBodyW, alignSelf: 'center' }]}>
          <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.65 }]}
          >
            <X size={24} color={palette.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        <View style={[styles.body, { maxWidth: maxBodyW, alignSelf: 'center', paddingBottom: insets.bottom + 20 }]}>
          <Text style={[styles.hint, { color: palette.muted }]}>
            Pinch or use +/− to zoom. Drag the image to position the square crop (crew avatars are circular in the app).
          </Text>

          <View style={[styles.canvasOuter, { borderColor: palette.border, backgroundColor: palette.panel }]}>
            <GestureHandlerRootView style={styles.canvasGestureRoot}>
              <GestureDetector gesture={canvasGesture}>
                <View style={styles.canvasClip} accessibilityLabel="Crop canvas">
                  <Animated.Image source={{ uri: imageUri }} style={cropImageStyle} resizeMode="stretch" />
                </View>
              </GestureDetector>
            </GestureHandlerRootView>
          </View>

          <Text style={[styles.adjustLabel, { color: palette.text }]}>Zoom</Text>
          <View style={styles.stepRow}>
            <Pressable onPress={() => bumpZoom(-0.1)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>−</Text>
            </Pressable>
            <Text style={[styles.stepVal, { color: palette.muted }]}>{zoomLabel.toFixed(1)}×</Text>
            <Pressable onPress={() => bumpZoom(0.1)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>+</Text>
            </Pressable>
          </View>

          <Text style={[styles.adjustLabel, { color: palette.text }]}>Position</Text>
          <View style={styles.stepRow}>
            <Pressable onPress={() => bumpFocus('x', -0.05)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>←</Text>
            </Pressable>
            <Pressable onPress={() => bumpFocus('x', 0.05)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>→</Text>
            </Pressable>
            <Pressable onPress={() => bumpFocus('y', -0.05)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>↑</Text>
            </Pressable>
            <Pressable onPress={() => bumpFocus('y', 0.05)} style={[styles.stepBtn, { borderColor: palette.border }]}>
              <Text style={[styles.stepBtnTxt, { color: palette.text }]}>↓</Text>
            </Pressable>
          </View>

          <Pressable
            disabled={applying}
            onPress={() => void onApplyPress()}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: palette.accent, opacity: applying ? 0.5 : pressed ? 0.88 : 1 },
            ]}
          >
            {applying ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>{applyLabel}</Text>}
          </Pressable>

          <Pressable onPress={onClose} style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.8 }]}>
            <Text style={[styles.cancelTxt, { color: palette.muted }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    width: '100%',
  },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  closeBtn: { padding: 8 },
  body: { flex: 1, width: '100%', paddingHorizontal: 16, paddingTop: 16 },
  hint: { fontSize: 13, fontWeight: '500', lineHeight: 19, marginBottom: 14 },
  canvasOuter: {
    width: SQUARE_CROP_PREVIEW_BOX,
    height: SQUARE_CROP_PREVIEW_BOX,
    alignSelf: 'center',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  canvasGestureRoot: { flex: 1 },
  canvasClip: {
    width: SQUARE_CROP_PREVIEW_BOX,
    height: SQUARE_CROP_PREVIEW_BOX,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  adjustLabel: { marginTop: 16, fontSize: 13, fontWeight: '700' },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  stepBtn: {
    minWidth: 44,
    height: 40,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnTxt: { fontSize: 18, fontWeight: '700' },
  stepVal: { fontSize: 14, fontWeight: '600', minWidth: 48, textAlign: 'center' },
  primaryBtn: {
    marginTop: 22,
    height: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  cancelBtn: { marginTop: 12, alignItems: 'center', paddingVertical: 10 },
  cancelTxt: { fontSize: 15, fontWeight: '600' },
});
