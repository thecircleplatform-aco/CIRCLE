import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { pickImageFromLibrary, pickMultipleImagesFromLibrary } from '../../lib/imageSend';
import {
  VIDEO_PICK_MAX_DURATION_SEC,
  pickVideoFromLibrary,
  uploadPickedVideo,
} from '../../lib/videoSend';

function formatVideoDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

type CircleTarget = { circleId: string; title: string };

export type CreateDropPayload = {
  text: string;
  imageUrl?: string;
  imageUrls?: string[];
  videoUrl?: string;
  videoDurationMs?: number | null;
  circleId?: string | null;
  visibility: 'circle' | 'public';
  postType?: string;
  payload?: Record<string, unknown>;
};

type Props = {
  visible: boolean;
  circles: CircleTarget[];
  onClose: () => void;
  onSubmit: (payload: CreateDropPayload) => Promise<void> | void;
};

const MAX_IMAGES = 8;

export default function CreateDropModal({ visible, circles, onClose, onSubmit }: Props) {
  const { theme } = useShellTheme();
  const [text, setText] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDurationMs, setVideoDurationMs] = useState<number | null>(null);
  const [videoDurationLabel, setVideoDurationLabel] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [pollA, setPollA] = useState('');
  const [pollB, setPollB] = useState('');
  const [pollOpen, setPollOpen] = useState(false);
  const [targetCircleId, setTargetCircleId] = useState<string | null>(circles[0]?.circleId || null);
  const [visibility, setVisibility] = useState<'circle' | 'public'>('circle');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const linkInputRef = useRef<TextInput>(null);

  const canPost = useMemo(() => {
    const t = text.trim().length > 0;
    const imgs = imageUrls.length > 0;
    const vid = !!videoUrl;
    const link = linkUrl.trim().length > 6;
    const poll = pollOpen && pollA.trim() && pollB.trim();
    return t || imgs || vid || link || poll;
  }, [text, imageUrls.length, videoUrl, linkUrl, pollOpen, pollA, pollB]);

  const pickAndUploadImage = async () => {
    if (uploadingImage || uploadingVideo || submitting) return;
    if (imageUrls.length >= MAX_IMAGES) {
      Alert.alert('Images', `You can attach up to ${MAX_IMAGES} images.`);
      return;
    }
    setUploadingImage(true);
    try {
      const picked = await pickImageFromLibrary();
      if (!picked) return;
      setImageUrls((prev) => [...prev, picked.publicUrl].slice(0, MAX_IMAGES));
      setVideoUrl(null);
      setVideoDurationLabel(null);
      setVideoDurationMs(null);
    } catch (e) {
      Alert.alert('Media', e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingImage(false);
    }
  };

  const pickAndUploadMultipleImages = async () => {
    if (uploadingImage || uploadingVideo || submitting) return;
    const remaining = MAX_IMAGES - imageUrls.length;
    if (remaining <= 0) {
      Alert.alert('Images', `You can attach up to ${MAX_IMAGES} images.`);
      return;
    }
    setUploadingImage(true);
    try {
      const batch = await pickMultipleImagesFromLibrary(remaining);
      if (!batch.length) return;
      setImageUrls((prev) => [...prev, ...batch.map((b) => b.publicUrl)].slice(0, MAX_IMAGES));
      setVideoUrl(null);
      setVideoDurationLabel(null);
      setVideoDurationMs(null);
    } catch (e) {
      Alert.alert('Media', e instanceof Error ? e.message : String(e));
    } finally {
      setUploadingImage(false);
    }
  };

  const pickAndUploadVideo = async () => {
    if (uploadingImage || uploadingVideo || submitting) return;
    setUploadingVideo(true);
    try {
      const pick = await pickVideoFromLibrary();
      if (!pick.ok) {
        if (pick.reason === 'permission') {
          Alert.alert(
            'Photo library access',
            'Circle needs permission to choose a video for your drop. You can enable it in system settings.'
          );
        }
        return;
      }
      if (pick.video.durationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert('Video length', `Clips must be ${VIDEO_PICK_MAX_DURATION_SEC} seconds or shorter.`);
        return;
      }
      const uploaded = await uploadPickedVideo(pick.video);
      setVideoUrl(uploaded.publicUrl);
      setVideoDurationMs(pick.video.durationMs);
      setVideoDurationLabel(
        pick.video.durationMs > 0 ? formatVideoDuration(pick.video.durationMs) : null
      );
      setImageUrls([]);
    } catch (e) {
      const raw = e instanceof Error ? e.message : String(e);
      const message =
        raw === 'R2_NOT_CONFIGURED'
          ? 'Video uploads are not available on this server yet (storage not configured).'
          : raw;
      Alert.alert('Video upload', message);
    } finally {
      setUploadingVideo(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.surface2, borderColor: theme.border }]}>
          <View style={[styles.grabber, { backgroundColor: theme.border }]} accessibilityLabel="Sheet handle" />
          <Text style={[styles.title, { color: theme.text }]}>{"What's your drop?"}</Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>Share with a Circle or on your public profile.</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            maxLength={600}
            placeholder="Share an insight, meme, question, or update..."
            placeholderTextColor={theme.placeholder}
            style={[styles.input, { borderColor: theme.inputBorder, color: theme.text, backgroundColor: theme.inputBg }]}
          />

          <View style={styles.mediaActionsRow}>
            <Pressable
              style={[
                styles.mediaBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
                (uploadingImage || uploadingVideo || submitting) && styles.postBtnDisabled,
              ]}
              disabled={uploadingImage || uploadingVideo || submitting}
              onPress={() => void pickAndUploadImage()}
            >
              {uploadingImage ? <ActivityIndicator size="small" color={theme.accent} /> : null}
              <Text style={[styles.mediaBtnText, { color: theme.text }]}>
                {uploadingImage ? 'Uploading…' : '1 photo'}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.mediaBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
                (uploadingImage || uploadingVideo || submitting) && styles.postBtnDisabled,
              ]}
              disabled={uploadingImage || uploadingVideo || submitting}
              onPress={() => void pickAndUploadMultipleImages()}
            >
              <Text style={[styles.mediaBtnText, { color: theme.text }]}>Multi</Text>
            </Pressable>
            <Pressable
              style={[
                styles.mediaBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
                (uploadingImage || uploadingVideo || submitting) && styles.postBtnDisabled,
              ]}
              disabled={uploadingImage || uploadingVideo || submitting}
              onPress={() => void pickAndUploadVideo()}
            >
              {uploadingVideo ? <ActivityIndicator size="small" color={theme.accent} /> : null}
              <Text style={[styles.mediaBtnText, { color: theme.text }]}>
                {uploadingVideo ? 'Uploading…' : 'Video'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.mediaActionsRow}>
            <Pressable
              style={[
                styles.mediaBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
                submitting && styles.postBtnDisabled,
              ]}
              disabled={submitting}
              onPress={() => {
                setPollOpen((v) => !v);
                if (!pollOpen) setLinkUrl('');
              }}
            >
              <Text style={[styles.mediaBtnText, { color: theme.text }]}>{pollOpen ? 'Poll · on' : 'Poll'}</Text>
            </Pressable>
            <Pressable
              style={[
                styles.mediaBtn,
                { borderColor: theme.inputBorder, backgroundColor: theme.inputBg },
                submitting && styles.postBtnDisabled,
              ]}
              disabled={submitting}
              onPress={() => {
                setPollOpen(false);
                setPollA('');
                setPollB('');
                requestAnimationFrame(() => linkInputRef.current?.focus());
              }}
            >
              <Text style={[styles.mediaBtnText, { color: theme.text }]}>Link</Text>
            </Pressable>
          </View>

          {pollOpen ? (
            <View style={{ gap: 8 }}>
              <Text style={[styles.label, { color: theme.textMuted }]}>Poll options</Text>
              <TextInput
                value={pollA}
                onChangeText={setPollA}
                placeholder="Option A"
                placeholderTextColor={theme.placeholder}
                style={[styles.smallInput, { borderColor: theme.inputBorder, color: theme.text, backgroundColor: theme.inputBg }]}
              />
              <TextInput
                value={pollB}
                onChangeText={setPollB}
                placeholder="Option B"
                placeholderTextColor={theme.placeholder}
                style={[styles.smallInput, { borderColor: theme.inputBorder, color: theme.text, backgroundColor: theme.inputBg }]}
              />
            </View>
          ) : (
            <TextInput
              ref={linkInputRef}
              value={linkUrl}
              onChangeText={setLinkUrl}
              placeholder="https://…"
              placeholderTextColor={theme.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.smallInput, { borderColor: theme.inputBorder, color: theme.text, backgroundColor: theme.inputBg }]}
            />
          )}

          <Text style={[styles.mediaHint, { color: theme.textMuted }]}>
            Video up to {VIDEO_PICK_MAX_DURATION_SEC}s
            {Platform.OS === 'ios' ? ' · trim in Photos before upload if needed' : ''}.
          </Text>

          {imageUrls.length ? (
            <View style={styles.mediaAttachedRow}>
              <Text style={[styles.mediaStatus, { color: theme.textMuted }]} numberOfLines={2}>
                {imageUrls.length} photo{imageUrls.length === 1 ? '' : 's'} attached
              </Text>
              <Pressable hitSlop={8} onPress={() => setImageUrls([])}>
                <Text style={[styles.mediaRemove, { color: theme.accent }]}>Clear</Text>
              </Pressable>
            </View>
          ) : null}
          {videoUrl ? (
            <View style={styles.mediaAttachedRow}>
              <Text style={[styles.mediaStatus, { color: theme.textMuted }]} numberOfLines={1}>
                {videoDurationLabel ? `Video · ${videoDurationLabel} · ready` : 'Video · ready'}
              </Text>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  setVideoUrl(null);
                  setVideoDurationLabel(null);
                  setVideoDurationMs(null);
                }}
              >
                <Text style={[styles.mediaRemove, { color: theme.accent }]}>Remove</Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={[styles.label, { color: theme.textMuted }]}>Post in</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {circles.map((c) => {
              const active = c.circleId === targetCircleId;
              return (
                <Pressable
                  key={c.circleId}
                  style={[
                    styles.pill,
                    {
                      borderColor: active ? theme.accent : theme.inputBorder,
                      backgroundColor: active ? theme.accentSoft : theme.inputBg,
                    },
                  ]}
                  onPress={() => {
                    setTargetCircleId(c.circleId);
                    setVisibility('circle');
                  }}
                >
                  <Text style={[styles.pillText, { color: active ? theme.text : theme.textMuted }]}>{c.title}</Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[
                styles.pill,
                {
                  borderColor: visibility === 'public' ? theme.accent : theme.inputBorder,
                  backgroundColor: visibility === 'public' ? theme.accentSoft : theme.inputBg,
                },
              ]}
              onPress={() => setVisibility('public')}
            >
              <Text style={[styles.pillText, { color: visibility === 'public' ? theme.text : theme.textMuted }]}>
                Public Profile
              </Text>
            </Pressable>
          </ScrollView>

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={[styles.cancelText, { color: theme.textMuted }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[
                styles.postBtn,
                { backgroundColor: theme.accent },
                (!canPost || uploadingImage || uploadingVideo || submitting) && styles.postBtnDisabled,
              ]}
              disabled={!canPost || uploadingImage || uploadingVideo || submitting}
              onPress={async () => {
                setSubmitting(true);
                try {
                  const pa = pollA.trim();
                  const pb = pollB.trim();
                  const link = linkUrl.trim();
                  let postType: string | undefined;
                  let payload: Record<string, unknown> | undefined;
                  if (pollOpen && pa && pb) {
                    postType = 'poll';
                    payload = { options: [pa, pb] };
                  } else if (link) {
                    postType = 'link';
                    payload = { url: link };
                  } else if (imageUrls.length > 1) {
                    postType = 'carousel';
                    payload = { images: imageUrls };
                  }
                  await onSubmit({
                    text: text.trim(),
                    imageUrl: imageUrls[0],
                    imageUrls: imageUrls.length ? imageUrls : undefined,
                    videoUrl: videoUrl || undefined,
                    videoDurationMs: videoDurationMs ?? undefined,
                    circleId: visibility === 'circle' ? targetCircleId : null,
                    visibility,
                    postType,
                    payload,
                  });
                  setText('');
                  setImageUrls([]);
                  setVideoUrl(null);
                  setVideoDurationLabel(null);
                  setVideoDurationMs(null);
                  setLinkUrl('');
                  setPollA('');
                  setPollB('');
                  setPollOpen(false);
                  onClose();
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <Text style={[styles.postText, { color: theme.accentFg }]}>{submitting ? 'Posting...' : 'Post'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.55)' },
  sheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 10,
    maxHeight: '92%',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
    opacity: 0.55,
  },
  title: { fontSize: 19, fontWeight: '900' },
  subtitle: { fontSize: 13, fontWeight: '500', marginTop: -2, marginBottom: 4 },
  input: {
    minHeight: 100,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    textAlignVertical: 'top',
  },
  smallInput: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 10,
    fontSize: 15,
  },
  mediaActionsRow: { flexDirection: 'row', gap: 8 },
  mediaBtn: {
    flex: 1,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  mediaBtnText: { fontWeight: '700', fontSize: 13 },
  mediaHint: { fontSize: 11, fontWeight: '600', marginTop: -4 },
  mediaAttachedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  mediaStatus: { fontSize: 12, fontWeight: '600', flex: 1 },
  mediaRemove: { fontSize: 12, fontWeight: '800' },
  label: { fontWeight: '700', fontSize: 12, textTransform: 'uppercase' },
  pills: { gap: 8 },
  pill: {
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  pillText: { fontWeight: '700', fontSize: 12 },
  actions: { marginTop: 4, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  cancelBtn: { paddingHorizontal: 10, paddingVertical: 8 },
  cancelText: { fontWeight: '700' },
  postBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  postBtnDisabled: { opacity: 0.45 },
  postText: { fontWeight: '900' },
});
