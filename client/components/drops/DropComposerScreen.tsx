import * as ImagePicker from 'expo-image-picker';
import { ChevronDown, ImagePlus, Pencil, Trash2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputSelectionChangeEventData,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Video as ExpoVideo, ResizeMode } from '../../lib/expoAv';

import FormattingToolbar, { type FormattingAction } from './FormattingToolbar';
import ImageCanvasEditor, { type ImageCanvasEdits } from './ImageCanvasEditor';
import DropAudienceStudio from './DropAudienceStudio';
import { useDropComposerDraft } from '../../hooks/useDropComposerDraft';
import { audienceSummaryLabel } from '../../lib/dropAudienceTypes';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { buildCreateDropBody, resolveDefaultCircleId } from '../../lib/dropComposerUtils';
import { loadLastDropCircleId, saveLastDropCircleId } from '../../lib/dropsComposerPrefs';
import { createDropApi } from '../../lib/dropsApi';
import { compressAndUploadPickedImage } from '../../lib/imageSend';
import { exportDropImageWithEdits } from '../../lib/dropImageEditExport';
import { tryRasterizeStudioEdit } from '../../lib/dropImageCanvasRasterize';
import { VIDEO_PICK_MAX_DURATION_SEC, uploadPickedVideo, type PickedVideo } from '../../lib/videoSend';
import { applyFormattingAction } from '../../src/shared/composer/richText';
import { registerExpoVideo, unregisterExpoVideo } from '../../lib/safeExpoAudio';

const MAX_IMAGES = 5;
const MEDIA_ASPECT = 4 / 5;
const MEDIA_FRAME_WIDTH = Dimensions.get('window').width - 32;

type CircleOption = { circleId: string; title: string };

type LocalImage = { uri: string; width: number; height: number };

type Props = {
  visible: boolean;
  userId: string | null;
  circles: CircleOption[];
  defaultCircleId?: string | null;
  adminShare?: boolean;
  onClose: () => void;
  onPosted: () => void | Promise<void>;
};

function assetIsVideo(asset: ImagePicker.ImagePickerAsset): boolean {
  if (asset.type === 'video') return true;
  const m = (asset.mimeType || '').toLowerCase();
  return m.startsWith('video/');
}

function pickedVideoFromAsset(asset: ImagePicker.ImagePickerAsset): PickedVideo {
  const mimeType =
    typeof asset.mimeType === 'string' && asset.mimeType.length > 0
      ? asset.mimeType.split(';')[0].trim()
      : 'video/mp4';
  return {
    uri: asset.uri,
    width: asset.width ?? 1280,
    height: asset.height ?? 720,
    durationMs:
      typeof asset.duration === 'number' && Number.isFinite(asset.duration)
        ? Math.max(0, Math.round(asset.duration))
        : 0,
    mimeType,
    ext: mimeType.includes('webm') ? 'webm' : 'mp4',
  };
}

export default function DropComposerScreen({
  visible,
  userId,
  circles,
  defaultCircleId,
  adminShare = false,
  onClose,
  onPosted,
}: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();

  const draft = useDropComposerDraft(userId);
  const {
    caption,
    setCaption,
    title,
    setTitle,
    localImages,
    setLocalImages,
    localVideo,
    setLocalVideo,
    selectedCircleId,
    setSelectedCircleId,
    audience,
    patchAudience,
    studioOpen,
    setStudioOpen,
    reset: resetDraft,
  } = draft;
  const [moreOpen, setMoreOpen] = useState(false);
  const [circlePickerOpen, setCirclePickerOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingImageUri, setEditingImageUri] = useState<string | null>(null);
  const [captionSelection, setCaptionSelection] = useState({ start: 0, end: 0 });
  const captionSelectionRef = useRef({ start: 0, end: 0 });
  const localVideoRef = useRef<React.ElementRef<typeof ExpoVideo> | null>(null);

  const canPost = useMemo(
    () => caption.trim().length > 0 || localImages.length > 0 || !!localVideo,
    [caption, localImages.length, localVideo]
  );

  const selectedCircle = useMemo(
    () => circles.find((c) => c.circleId === selectedCircleId) ?? null,
    [circles, selectedCircleId]
  );

  useEffect(() => {
    if (!localVideo || Platform.OS === 'web') return;
    const video = localVideoRef.current;
    if (!video) return;
    registerExpoVideo(video);
    return () => {
      unregisterExpoVideo(video);
    };
  }, [localVideo]);

  const restrictNoMatches =
    audience.mode === 'restrict' && audience.preview != null && audience.preview.eligibleCount === 0;

  const resetForm = useCallback(() => {
    resetDraft();
    setMoreOpen(false);
    setCirclePickerOpen(false);
    setPosting(false);
    setStatusLabel(null);
    setError(null);
    setEditingImageUri(null);
  }, [resetDraft]);

  useEffect(() => {
    if (!visible) {
      resetForm();
      return;
    }
    let alive = true;
    void (async () => {
      const lastUsed = userId ? await loadLastDropCircleId(userId) : null;
      if (!alive) return;
      setSelectedCircleId(
        resolveDefaultCircleId(circles, {
          lastUsed,
          filterSelected: defaultCircleId ?? null,
        })
      );
    })();
    return () => {
      alive = false;
    };
  }, [visible, userId, circles, defaultCircleId, resetForm]);

  const pickMedia = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const remaining = MAX_IMAGES - localImages.length;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: !localVideo && remaining > 1,
      selectionLimit: localVideo ? 1 : Math.max(1, remaining),
      quality: 0.92,
      videoMaxDuration: VIDEO_PICK_MAX_DURATION_SEC,
    });
    if (result.canceled || !result.assets?.length) return;

    const assets = result.assets.slice(0, MAX_IMAGES);
    const videoIdx = assets.findIndex(assetIsVideo);
    if (videoIdx >= 0) {
      const picked = pickedVideoFromAsset(assets[videoIdx]!);
      if (picked.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert('Video length', `Video will be limited to ${VIDEO_PICK_MAX_DURATION_SEC}s.`);
      }
      setLocalVideo(picked);
      setLocalImages([]);
      return;
    }

    const next: LocalImage[] = assets.map((a) => ({
      uri: a.uri,
      width: a.width ?? 1600,
      height: a.height ?? 1600,
    }));
    setLocalImages((prev) => [...prev, ...next].slice(0, MAX_IMAGES));
    setLocalVideo(null);
  };

  const handlePost = async () => {
    if (!userId || !canPost || posting) return;
    if (!selectedCircleId && circles.length > 0) {
      setError(t('drops.compose.pickCircle'));
      return;
    }
    setPosting(true);
    setError(null);
    setStatusLabel(t('drops.compose.uploading'));
    try {
      let imageUrls: string[] | undefined;
      let videoUrl: string | undefined;

      if (localVideo) {
        const up = await uploadPickedVideo(localVideo);
        videoUrl = up.publicUrl;
      } else if (localImages.length) {
        imageUrls = [];
        for (let i = 0; i < localImages.length; i++) {
          const img = localImages[i]!;
          setStatusLabel(`${t('drops.compose.uploading')} (${i + 1}/${localImages.length})`);
          const up = await compressAndUploadPickedImage(img.uri, img.width, img.height);
          imageUrls.push(up.publicUrl);
        }
      }

      setStatusLabel(t('drops.compose.posting'));
      const body = buildCreateDropBody({
        text: caption,
        title: title.trim() || undefined,
        imageUrls,
        videoUrl,
        circleId: selectedCircleId,
        advanced: moreOpen && Boolean(title.trim()),
        audience,
      });
      if (adminShare) {
        body.payload = { ...(body.payload || {}), adminShared: true };
      }
      await createDropApi(userId, body);
      if (selectedCircleId) await saveLastDropCircleId(userId, selectedCircleId);
      await onPosted();
      resetForm();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPosting(false);
      setStatusLabel(null);
    }
  };

  if (!visible) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <View style={[styles.root, { backgroundColor: theme.bg, paddingTop: insets.top }]}>
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <Pressable onPress={onClose} disabled={posting} style={styles.headerSide} accessibilityRole="button">
            <Text style={[styles.cancel, { color: theme.text }]}>{t('drops.compose.cancel')}</Text>
          </Pressable>
          <Text style={[styles.headerTitle, { color: theme.text }]}>{t('drops.compose.title')}</Text>
          <Pressable
            onPress={() => void handlePost()}
            disabled={!canPost || posting || circles.length === 0 || !selectedCircleId || restrictNoMatches || audience.previewStale}
            style={[styles.headerSide, styles.headerSideEnd]}
            accessibilityRole="button"
          >
            {posting ? (
              <ActivityIndicator size="small" color={theme.accent} />
            ) : (
              <Text
                style={[
                  styles.postBtnLabel,
                  { color: canPost && selectedCircleId !== null ? theme.accent : theme.textMuted },
                ]}
              >
                {t('drops.compose.post')}
              </Text>
            )}
          </Pressable>
        </View>

        {statusLabel ? (
          <View style={[styles.statusBar, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.statusText, { color: theme.accent }]}>{statusLabel}</Text>
          </View>
        ) : null}
        {error ? (
          <View style={[styles.errorBar, { backgroundColor: theme.errorBg }]}>
            <Text style={[styles.errorText, { color: theme.errorText }]}>
              {t('drops.compose.postFailed')}: {error}
            </Text>
          </View>
        ) : null}

        <ScrollView
          contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          {localVideo || localImages.length ? (
            <View
              style={[styles.mediaFrame, { backgroundColor: theme.surface2, borderColor: theme.border }]}
            >
            {localVideo ? (
              <View style={styles.mediaFill}>
                <ExpoVideo
                  ref={localVideoRef}
                  source={{ uri: localVideo.uri }}
                  style={styles.mediaPreview}
                  resizeMode={ResizeMode.COVER}
                  useNativeControls
                  isMuted
                  shouldPlay={false}
                />
                <Pressable
                  style={[styles.mediaBadge, { backgroundColor: theme.surface }]}
                  onPress={() => setLocalVideo(null)}
                >
                  <Trash2 size={14} color={theme.text} />
                  <Text style={[styles.mediaBadgeText, { color: theme.text }]}>{t('drops.compose.removeMedia')}</Text>
                </Pressable>
              </View>
            ) : localImages.length ? (
              <View style={styles.mediaFill}>
                <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.mediaCarousel}>
                  {localImages.map((img, idx) => (
                    <View key={`${img.uri}-${idx}`} style={[styles.carouselSlide, { width: MEDIA_FRAME_WIDTH }]}>
                      <Image source={{ uri: img.uri }} style={styles.mediaPreview} resizeMode="cover" />
                      <View style={styles.mediaOverlayActions}>
                        <Pressable
                          style={[styles.mediaOverlayBtn, { backgroundColor: theme.surface }]}
                          onPress={() => setEditingImageUri(img.uri)}
                        >
                          <Pencil size={14} color={theme.text} />
                        </Pressable>
                        <Pressable
                          style={[styles.mediaOverlayBtn, { backgroundColor: theme.surface }]}
                          onPress={() => setLocalImages((prev) => prev.filter((_, i) => i !== idx))}
                        >
                          <Trash2 size={14} color={theme.text} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </ScrollView>
                {localImages.length < MAX_IMAGES ? (
                  <Pressable
                    style={[styles.addMoreFab, { backgroundColor: theme.accent }]}
                    onPress={() => void pickMedia()}
                  >
                    <ImagePlus size={18} color={theme.accentFg} />
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            </View>
          ) : (
            <Pressable
              onPress={() => void pickMedia()}
              style={[styles.mediaFrame, { backgroundColor: theme.surface2, borderColor: theme.border }]}
              accessibilityRole="button"
              accessibilityLabel={t('drops.compose.addMedia')}
            >
              <View style={styles.mediaEmpty}>
                <ImagePlus size={32} color={theme.textMuted} strokeWidth={2} />
                <Text style={[styles.mediaEmptyText, { color: theme.textMuted }]}>{t('drops.compose.addMedia')}</Text>
              </View>
            </Pressable>
          )}

          <TextInput
            value={caption}
            onChangeText={setCaption}
            onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
              const sel = e.nativeEvent.selection;
              captionSelectionRef.current = sel;
              if (Platform.OS !== 'web') setCaptionSelection(sel);
            }}
            selection={Platform.OS === 'web' ? undefined : captionSelection}
            placeholder={t('drops.compose.captionPlaceholder')}
            placeholderTextColor={theme.placeholder}
            multiline
            style={[
              styles.captionInput,
              styles.captionInputWeb,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg },
            ]}
          />

          <View style={styles.postToRow}>
            <Text style={[styles.postToLabel, { color: theme.textMuted }]}>{t('drops.compose.postTo')}</Text>
            {circles.length === 0 ? (
              <Text style={[styles.noCircles, { color: theme.textMuted }]}>{t('drops.compose.noCircles')}</Text>
            ) : (
              <Pressable
                onPress={() => setCirclePickerOpen((v) => !v)}
                style={[styles.circlePickerBtn, { borderColor: theme.border, backgroundColor: theme.inputBg }]}
                accessibilityRole="button"
                accessibilityLabel={t('drops.compose.pickCircle')}
              >
                <Text style={[styles.circlePickerLabel, { color: theme.text }]} numberOfLines={1}>
                  {selectedCircle?.title ?? t('drops.compose.pickCircle')}
                </Text>
                <ChevronDown size={16} color={theme.textMuted} />
              </Pressable>
            )}
          </View>

          {circlePickerOpen && circles.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.circleChips}>
              {circles.map((c) => {
                const active = c.circleId === selectedCircleId;
                return (
                  <Pressable
                    key={c.circleId}
                    onPress={() => {
                      setSelectedCircleId(c.circleId);
                      setCirclePickerOpen(false);
                    }}
                    style={[
                      styles.circleChip,
                      {
                        borderColor: active ? theme.accent : theme.border,
                        backgroundColor: active ? theme.accentSoft : theme.surface,
                      },
                    ]}
                  >
                    <Text style={[styles.circleChipText, { color: active ? theme.accent : theme.text }]} numberOfLines={1}>
                      {c.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {circles.length > 0 && selectedCircle ? (
            <Pressable
              onPress={() => setStudioOpen(true)}
              style={[styles.audienceRow, { borderColor: theme.border, backgroundColor: theme.inputBg }]}
              accessibilityRole="button"
              accessibilityLabel={t('drops.audience.whoSeesThis')}
            >
              <Text style={[styles.postToLabel, { color: theme.textMuted }]}>{t('drops.audience.whoSeesThis')}</Text>
              <View style={styles.audienceRowValue}>
                <Text style={[styles.audienceSummary, { color: theme.text }]} numberOfLines={1}>
                  {audienceSummaryLabel(audience, selectedCircle.title, t)}
                </Text>
                <ChevronDown size={16} color={theme.textMuted} />
              </View>
            </Pressable>
          ) : null}

          {restrictNoMatches ? (
            <Text style={[styles.noMatchesHint, { color: theme.errorText }]}>{t('drops.audience.noMatches')}</Text>
          ) : null}

          <Pressable
            onPress={() => setMoreOpen((v) => !v)}
            style={[styles.moreToggle, { borderColor: theme.border }]}
          >
            <Text style={[styles.moreToggleText, { color: theme.text }]}>{t('drops.compose.more')}</Text>
            <ChevronDown
              size={16}
              color={theme.textMuted}
              style={{ transform: [{ rotate: moreOpen ? '180deg' : '0deg' }] }}
            />
          </Pressable>

          {moreOpen ? (
            <View style={styles.morePanel}>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder={t('drops.compose.titleOptional')}
                placeholderTextColor={theme.placeholder}
                style={[
                  styles.titleInput,
                  { color: theme.text, borderColor: theme.border, backgroundColor: theme.inputBg },
                ]}
              />
              <FormattingToolbar
                variant="icons"
                onAction={(action: FormattingAction) =>
                  setCaption((prev) => {
                    const next = applyFormattingAction(prev, action, captionSelectionRef.current);
                    if (Platform.OS !== 'web' && next.selection) {
                      requestAnimationFrame(() => setCaptionSelection(next.selection!));
                    }
                    captionSelectionRef.current = next.selection ?? captionSelectionRef.current;
                    return next.text;
                  })
                }
              />
            </View>
          ) : null}
        </ScrollView>

        <DropAudienceStudio
          visible={studioOpen}
          userId={userId}
          circleId={selectedCircleId}
          circleTitle={selectedCircle?.title ?? ''}
          caption={caption}
          audience={audience}
          onPatchAudience={patchAudience}
          onApply={() => setStudioOpen(false)}
          onClose={() => setStudioOpen(false)}
        />

        <ImageCanvasEditor
          visible={!!editingImageUri}
          imageUrl={editingImageUri}
          features="studio"
          onClose={() => setEditingImageUri(null)}
          onSave={async (edits: ImageCanvasEdits) => {
            if (!editingImageUri) return;
            const replaced = editingImageUri;
            try {
              const flat = await tryRasterizeStudioEdit(editingImageUri, edits);
              const exported =
                flat ??
                (await exportDropImageWithEdits(editingImageUri, {
                  crop: edits.crop,
                  rotation: edits.rotation,
                }));
              setLocalImages((prev) =>
                prev.map((img) =>
                  img.uri === replaced
                    ? { uri: exported.uri, width: exported.width, height: exported.height }
                    : img
                )
              );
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
  },
  headerSide: { minWidth: 72, paddingVertical: 8 },
  headerSideEnd: { alignItems: 'flex-end' },
  cancel: { fontSize: 15, fontWeight: '600' },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '800' },
  postBtnLabel: { fontSize: 15, fontWeight: '800' },
  statusBar: { paddingHorizontal: 14, paddingVertical: 8 },
  statusText: { fontSize: 13, fontWeight: '700' },
  errorBar: { paddingHorizontal: 14, paddingVertical: 8 },
  errorText: { fontSize: 13, fontWeight: '600' },
  body: { padding: 16, gap: 14 },
  mediaFrame: {
    width: '100%',
    aspectRatio: MEDIA_ASPECT,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  mediaFill: { flex: 1, position: 'relative' },
  mediaCarousel: { flex: 1 },
  mediaPreview: { width: '100%', height: '100%' },
  carouselSlide: { width: '100%', height: '100%', position: 'relative' },
  mediaEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  mediaEmptyText: { fontSize: 14, fontWeight: '600' },
  mediaBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  mediaBadgeText: { fontSize: 12, fontWeight: '700' },
  mediaOverlayActions: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    gap: 8,
  },
  mediaOverlayBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMoreFab: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionInput: {
    minHeight: 100,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  captionInputWeb: Platform.select({
    web: { outlineStyle: 'none', outlineWidth: 0 } as object,
    default: {},
  }),
  postToRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  audienceRow: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  audienceRowValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  audienceSummary: { flex: 1, fontSize: 14, fontWeight: '700' },
  noMatchesHint: { fontSize: 13, fontWeight: '700' },
  postToLabel: { fontSize: 14, fontWeight: '700' },
  noCircles: { flex: 1, fontSize: 13, fontWeight: '600' },
  circlePickerBtn: {
    flex: 1,
    minWidth: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  circlePickerLabel: { flex: 1, fontSize: 14, fontWeight: '700' },
  circleChips: { gap: 8, paddingVertical: 4 },
  circleChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: 200,
  },
  circleChipText: { fontSize: 13, fontWeight: '700' },
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  moreToggleText: { fontSize: 14, fontWeight: '700' },
  morePanel: { gap: 10 },
  titleInput: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '600',
  },
});
