import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputSelectionChangeEventData, type NativeSyntheticEvent } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowBigUp,
  Layers,
  Trash2,
  Video,
  X,
  CircleHelp,
  Plus,
} from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { ShellTheme } from '../../lib/shellTheme';
import { compressAndUploadPickedImage, pickMultipleImagesFromLibrary, uploadPreparedJpeg } from '../../lib/imageSend';
import { exportDropImageWithEdits } from '../../lib/dropImageEditExport';
import { tryRasterizeStudioEdit } from '../../lib/dropImageCanvasRasterize';
import ImageCanvasEditor, { type ImageCanvasEdits } from './ImageCanvasEditor';
import { parseInlineRichText } from '../../src/shared/composer/richText';
import { uploadPickedVideo, VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime, type PickedVideo } from '../../lib/videoSend';
import { Video as ExpoVideo, ResizeMode } from '../../lib/expoAv';
import { useDropsUploadProgress } from '../../lib/dropsUploadProgress';
import { motionEaseNativeOut, motionMs } from '../../lib/appMotion';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: { text: string; imageUrls?: string[]; videoUrl?: string }) => Promise<void> | void;
};

const QUICK_DROP_MAX_IMAGES = 5;
/** Square 1:1 preview tiles; 64 aligns to an 8px grid and reads well in the composer. */
const DROP_THUMB_SIZE = 64;
const THUMB_HOVER_SCALE = Platform.OS === 'web' ? 1.14 : 1.06;

function assetIsVideo(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true;
  const m = (asset.mimeType || '').toLowerCase();
  return m.startsWith('video/');
}

function pickedVideoFromLibraryAsset(asset: ImagePicker.ImagePickerAsset): PickedVideo {
  const mimeType =
    typeof asset.mimeType === 'string' && asset.mimeType.length > 0
      ? asset.mimeType.split(';')[0].trim()
      : 'video/mp4';
  const ext = videoExtFromMime(mimeType);
  return {
    uri: asset.uri,
    width: asset.width ?? 1280,
    height: asset.height ?? 720,
    durationMs:
      typeof asset.duration === 'number' && Number.isFinite(asset.duration)
        ? Math.max(0, Math.round(asset.duration))
        : 0,
    mimeType,
    ext,
  };
}
const THUMB_SELECTED_SCALE = 1.1;

type ThumbProps = {
  uri: string;
  index: number;
  theme: ShellTheme;
  isSelected: boolean;
  onPress: () => void;
};

function QuickDropComposerThumb({ uri, index: _index, theme, isSelected, onPress }: ThumbProps) {
  void _index;
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const [hovered, setHovered] = useState(false);

  const targetScale = isSelected ? THUMB_SELECTED_SCALE : hovered ? THUMB_HOVER_SCALE : 1;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: targetScale,
      friction: 9,
      tension: 220,
      useNativeDriver: true,
    }).start();
  }, [targetScale, scaleAnim]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="imagebutton"
      accessibilityLabel="Photo thumbnail. Tap for crop, delete, or cover options."
      style={[styles.thumbChrome, isSelected ? styles.thumbChromeSelected : null]}
      onHoverIn={() => {
        if (Platform.OS === 'web') setHovered(true);
      }}
      onHoverOut={() => {
        if (Platform.OS === 'web') setHovered(false);
      }}
    >
      <Animated.View
        style={[
          styles.thumbClip,
          {
            transform: [{ scale: scaleAnim }],
            borderColor: isSelected ? theme.accent : theme.inputBorder,
            borderWidth: isSelected ? 2 : StyleSheet.hairlineWidth,
            ...(Platform.OS === 'web'
              ? {
                  boxShadow: isSelected
                    ? '0 8px 24px rgba(15, 23, 42, 0.18)'
                    : hovered
                      ? '0 6px 18px rgba(15, 23, 42, 0.12)'
                      : '0 1px 3px rgba(15, 23, 42, 0.08)',
                }
              : {}),
          },
        ]}
      >
        <Image source={{ uri }} style={styles.thumbImage} resizeMode="cover" />
      </Animated.View>
    </Pressable>
  );
}

export default function QuickDropComposer({ visible, onClose, onSubmit }: Props) {
  const { theme } = useShellTheme();
  const uploadProgress = useDropsUploadProgress();
  const [text, setText] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [activeThumbIndex, setActiveThumbIndex] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const selectionRef = useRef({ start: 0, end: 0 });
  const [editingImageUri, setEditingImageUri] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);
  const sheetAnim = useRef(new Animated.Value(20)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const canPost = useMemo(() => text.trim().length > 0 || images.length > 0 || !!videoUrl, [text, images.length, videoUrl]);
  const segments = useMemo(() => parseInlineRichText(text), [text]);

  useEffect(() => {
    if (!visible) return;
    Animated.parallel([
      Animated.timing(sheetAnim, {
        toValue: 0,
        duration: motionMs.sheet,
        easing: motionEaseNativeOut,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: motionMs.sheet - 20,
        easing: motionEaseNativeOut,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, opacityAnim, sheetAnim]);

  useEffect(() => {
    if (!visible) {
      setActiveThumbIndex(null);
    }
  }, [visible]);

  useEffect(() => {
    setActiveThumbIndex((prev) => {
      if (prev == null) return prev;
      return prev >= images.length ? null : prev;
    });
  }, [images.length]);

  const attachDropMedia = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: QUICK_DROP_MAX_IMAGES,
      quality: 0.92,
      videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
    });
    if (result.canceled || !result.assets?.length) return;

    const assets = result.assets.slice(0, QUICK_DROP_MAX_IMAGES);
    const firstVideoIdx = assets.findIndex(assetIsVideo);
    if (firstVideoIdx >= 0) {
      const picked = pickedVideoFromLibraryAsset(assets[firstVideoIdx]!);
      if (picked.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert('Video length', `Video will be limited to ${VIDEO_PICK_MAX_DURATION_SEC}s.`);
      }
      try {
        const up = await uploadPickedVideo(picked);
        setVideoUrl(up.publicUrl);
        setImages([]);
      } catch (e) {
        Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
      }
      return;
    }

    try {
      const urls: string[] = [];
      for (const asset of assets) {
        const uploaded = await compressAndUploadPickedImage(
          asset.uri,
          asset.width ?? 1600,
          asset.height ?? 1600
        );
        urls.push(uploaded.publicUrl);
      }
      setImages(urls.slice(0, QUICK_DROP_MAX_IMAGES));
      setVideoUrl(null);
    } catch (e) {
      Alert.alert('Upload failed', e instanceof Error ? e.message : String(e));
    }
  };

  const addMoreImages = async () => {
    const remaining = QUICK_DROP_MAX_IMAGES - images.length;
    if (remaining <= 0) return;
    const batch = await pickMultipleImagesFromLibrary(remaining);
    if (!batch.length) return;
    setImages((prev) => [...prev, ...batch.map((item) => item.publicUrl)].slice(0, QUICK_DROP_MAX_IMAGES));
    setVideoUrl(null);
  };

  if (!visible) return null;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <Animated.View
        style={[
          styles.sheet,
          { backgroundColor: theme.surface, borderColor: theme.border, opacity: opacityAnim, transform: [{ translateY: sheetAnim }] },
        ]}
      >
        {videoUrl ? (
          <View style={styles.videoPreviewWrap}>
            <View style={[styles.videoTag, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
              <Video size={14} color={theme.text} />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 12 }}>Video attached</Text>
              <Pressable onPress={() => setVideoUrl(null)}><Text style={{ color: theme.accent, fontWeight: '800' }}>Remove</Text></Pressable>
            </View>
            <ExpoVideo
              source={{ uri: videoUrl }}
              style={styles.videoPreview}
              resizeMode={ResizeMode.COVER}
              useNativeControls
              isMuted
              shouldPlay={false}
            />
          </View>
        ) : null}
        {uploadProgress.active ? (
          <View style={styles.uploadCompactRow}>
            <View style={[styles.uploadCompactBadge, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}>
              <View style={[styles.uploadCompactRing, { borderColor: theme.accent }]}>
                <Text style={[styles.uploadCompactText, { color: theme.accent }]}>
                  {Math.max(1, uploadProgress.percentage)}%
                </Text>
              </View>
            </View>
          </View>
        ) : null}
        <View style={[styles.inputWrap, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}>
          {images.length ? (
            <View style={styles.previewBlockInner}>
              <View style={styles.previewRow}>
                {images.length < QUICK_DROP_MAX_IMAGES ? (
                  <Pressable
                    onPress={() => {
                      setActiveThumbIndex(null);
                      void addMoreImages();
                    }}
                    style={[styles.addMoreThumb, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Add more images (${images.length}/${QUICK_DROP_MAX_IMAGES})`}
                  >
                    <Plus size={16} color={theme.textMuted} />
                    <Text style={[styles.addMoreText, { color: theme.textMuted }]}>Add</Text>
                  </Pressable>
                ) : null}
                {images.slice(0, QUICK_DROP_MAX_IMAGES).map((uri, idx) => (
                  <QuickDropComposerThumb
                    key={`${uri}-${idx}`}
                    uri={uri}
                    index={idx}
                    theme={theme}
                    isSelected={activeThumbIndex === idx}
                    onPress={() => setActiveThumbIndex((prev) => (prev === idx ? null : idx))}
                  />
                ))}
                <Pressable
                  accessibilityLabel="Remove all photos"
                  style={[styles.remove, { borderColor: theme.inputBorder }]}
                  onPress={() => {
                    setActiveThumbIndex(null);
                    setImages([]);
                  }}
                >
                  <X size={14} color={theme.text} />
                </Pressable>
              </View>
              {activeThumbIndex !== null &&
              images[activeThumbIndex] &&
              activeThumbIndex < images.length ? (
                <View
                  style={[styles.thumbActionsBar, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
                >
                  <Text style={[styles.thumbActionsLabel, { color: theme.textMuted }]}>
                    Photo {activeThumbIndex + 1} of {images.length}
                  </Text>
                  <View style={styles.thumbActionsRowOuter}>
                    <View style={styles.thumbActionsRow}>
                      <Pressable
                        style={[styles.thumbChip, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                        onPress={() => {
                          setEditingImageUri(images[activeThumbIndex]!);
                          setActiveThumbIndex(null);
                        }}
                      >
                        <Layers size={15} color={theme.text} />
                        <Text style={[styles.thumbChipText, { color: theme.text }]}>Studio</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.thumbChip, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                        onPress={() => {
                          const idx = activeThumbIndex!;
                          setImages((prev) => prev.filter((_, i) => i !== idx));
                          setActiveThumbIndex(null);
                        }}
                      >
                        <Trash2 size={15} color={theme.text} />
                        <Text style={[styles.thumbChipText, { color: theme.text }]}>Delete</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.thumbChip, { borderColor: theme.inputBorder, backgroundColor: theme.surface }]}
                        onPress={() => {
                          const idx = activeThumbIndex!;
                          setImages((prev) => {
                            if (idx <= 0 || idx >= prev.length) return prev;
                            const next = [...prev];
                            const [picked] = next.splice(idx, 1);
                            next.unshift(picked);
                            return next;
                          });
                          setActiveThumbIndex(0);
                        }}
                      >
                        <ArrowBigUp size={15} color={theme.text} />
                        <Text style={[styles.thumbChipText, { color: theme.text }]}>Cover</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityLabel="Close photo options"
                      style={[styles.thumbChipMuted, { borderColor: theme.inputBorder }]}
                      onPress={() => setActiveThumbIndex(null)}
                    >
                      <Text style={[styles.thumbChipText, { color: theme.textMuted }]}>Done</Text>
                    </Pressable>
                  </View>
                </View>
              ) : activeThumbIndex === null ? (
                <Text style={[styles.thumbHint, { color: theme.textMuted }]}>
                  {Platform.OS === 'web' ? 'Hover a photo to zoom · click for options.' : 'Tap a photo for crop, delete, or cover.'}
                </Text>
              ) : null}
            </View>
          ) : null}
          <View style={styles.inputTextShell}>
            <Text style={[styles.richText, { color: theme.text }]} pointerEvents="none">
              {segments.length ? (
                segments.map((part, idx) => (
                  <Text
                    key={`${part.text}-${idx}`}
                    style={[
                      part.bold ? styles.bold : null,
                      part.italic ? styles.italic : null,
                      part.strike ? styles.strike : null,
                      part.mono ? styles.mono : null,
                    ]}
                  >
                    {part.text}
                  </Text>
                ))
              ) : (
                <Text style={{ color: theme.placeholder }}>Share your drop...</Text>
              )}
            </Text>
            <TextInput
              ref={inputRef}
              autoFocus
              multiline
              value={text}
              onChangeText={setText}
              onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
                const sel = e.nativeEvent.selection;
                selectionRef.current = sel;
                if (Platform.OS !== 'web') setSelection(sel);
              }}
              selection={Platform.OS === 'web' ? undefined : selection}
              selectionColor={theme.text}
              cursorColor={theme.text}
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              importantForAutofill="no"
              onFocus={() => setActiveThumbIndex(null)}
              style={[
                styles.input,
                styles.inputWebNoFocusRing,
                {
                  color: 'transparent',
                  ...(Platform.OS === 'web' ? ({ caretColor: theme.text } as const) : {}),
                },
              ]}
              placeholder=""
            />
          </View>
          <View style={styles.inputChromeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add photos or a video from your library"
              style={[styles.iconBtn, { borderColor: theme.inputBorder }]}
              onPress={() => void attachDropMedia()}
            >
              <Plus size={18} color={theme.text} />
            </Pressable>
          </View>
        </View>
        <View style={styles.footerRow}>
          <Pressable
            style={[styles.helpBtn, { borderColor: theme.inputBorder, backgroundColor: theme.inputBg }]}
            onPress={() =>
              Alert.alert(
                'Creator Studio',
                'Wanna create more advanced post?\nDouble click on + icon to go to creator studio.'
              )
            }
          >
            <CircleHelp size={14} color={theme.textMuted} />
          </Pressable>
          <Text style={[styles.helpText, { color: theme.textMuted }]} numberOfLines={1}>
            Wanna create more advanced post?
          </Text>
          <Pressable
            disabled={!canPost || posting}
            style={[styles.postBtn, { backgroundColor: theme.accent }, (!canPost || posting) && styles.disabled]}
            onPress={async () => {
              if (!canPost || posting) return;
              const submitText = text.trim();
              const submitImages = images.length ? [...images] : undefined;
              const submitVideo = videoUrl || undefined;
              // Optimistic close: dismiss composer immediately, then submit in background.
              onClose();
              try {
                setPosting(true);
                await onSubmit({ text: submitText, imageUrls: submitImages, videoUrl: submitVideo });
                setText('');
                setImages([]);
                setVideoUrl(null);
              } catch (e) {
                Alert.alert('Post failed', e instanceof Error ? e.message : String(e));
              } finally {
                setPosting(false);
              }
            }}
          >
            <Text style={[styles.postText, { color: theme.accentFg }]}>{posting ? 'Posting...' : 'Post'}</Text>
          </Pressable>
        </View>
        <ImageCanvasEditor
          visible={!!editingImageUri}
          imageUrl={editingImageUri}
          features="studio"
          onClose={() => setEditingImageUri(null)}
          onSave={async (edits: ImageCanvasEdits) => {
            if (!editingImageUri) return;
            try {
              const flat = await tryRasterizeStudioEdit(editingImageUri, edits);
              const exported =
                flat ??
                (await exportDropImageWithEdits(editingImageUri, {
                  crop: edits.crop,
                  rotation: edits.rotation,
                }));
              const uploaded = await uploadPreparedJpeg(exported.uri, exported.width, exported.height, {
                progressLabel: flat ? 'Saving edit' : 'Saving crop',
              });
              const replaced = editingImageUri;
              setImages((prev) => prev.map((u) => (u === replaced ? uploaded.publicUrl : u)));
            } catch (e) {
              Alert.alert(
                'Edit failed',
                e instanceof Error
                  ? `${e.message}\n\nTip: Retry from the native app if the browser blocks exporting this image (CORS).`
                  : String(e)
              );
            } finally {
              setEditingImageUri(null);
            }
          }}
        />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', zIndex: 120 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.45)' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10 },
  previewBlockInner: { gap: 8, overflow: 'visible', paddingBottom: 4 },
  previewRow: { flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap', overflow: 'visible' },
  thumbChrome: {
    width: DROP_THUMB_SIZE,
    height: DROP_THUMB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    zIndex: 0,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as const } : {}),
  },
  thumbChromeSelected: {
    zIndex: 8,
    elevation: 10,
  },
  thumbClip: {
    width: DROP_THUMB_SIZE,
    height: DROP_THUMB_SIZE,
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#cbd5e1',
  },
  thumbImage: { width: '100%', height: '100%' },
  thumbActionsBar: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  thumbActionsLabel: { fontSize: 11, fontWeight: '700' },
  thumbActionsRowOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  thumbActionsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  thumbChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  thumbChipMuted: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  thumbChipText: { fontSize: 12, fontWeight: '800' },
  thumbHint: { fontSize: 11, fontWeight: '600', paddingLeft: 2 },
  addMoreThumb: {
    width: DROP_THUMB_SIZE,
    height: DROP_THUMB_SIZE,
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  addMoreText: { fontSize: 11, fontWeight: '700' },
  remove: { width: 30, height: 30, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  videoTag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    minHeight: 36,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  videoPreviewWrap: { gap: 8 },
  videoPreview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    backgroundColor: '#0f172a',
  },
  uploadCompactRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  uploadCompactBadge: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    padding: 4,
  },
  uploadCompactRing: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadCompactText: { fontSize: 10, fontWeight: '800' },
  inputWrap: {
    minHeight: 144,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    position: 'relative',
    gap: 8,
  },
  inputTextShell: {
    alignSelf: 'stretch',
    width: '100%',
    minWidth: 0,
    minHeight: 96,
    position: 'relative',
  },
  inputChromeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  richText: {
    position: 'absolute',
    left: 10,
    right: 10,
    top: 6,
    bottom: 6,
    fontSize: 16,
    lineHeight: 22,
  },
  input: {
    ...StyleSheet.absoluteFillObject,
    paddingTop: 6,
    paddingBottom: 6,
    paddingRight: 10,
    paddingLeft: 10,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  inputWebNoFocusRing: Platform.select({
    web: {
      borderWidth: 0,
      outlineWidth: 0,
      outlineColor: 'transparent',
      boxShadow: 'none',
    },
    default: {},
  }),
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: 'monospace' },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
  },
  helpBtn: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  helpText: { flex: 1, minWidth: 0, fontSize: 12, fontWeight: '600' },
  iconBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  postBtn: { minHeight: 36, borderRadius: 18, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  postText: { fontWeight: '900' },
});
